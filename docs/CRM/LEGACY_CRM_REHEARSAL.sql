-- Disposable branch only. Run as one script in one session, stopping on error.
-- This rehearsal takes locks and always rolls back. Exclude from migrations.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '10s';
SET LOCAL search_path = pg_catalog;
SET LOCAL row_security = off;

-- Supply both IDs from the branch creation result in a working copy only.
-- Check the connected target before creating a schema or locking tables.
DO $target$
DECLARE
  parent_id constant text := '<admin-branch-id>';
  child_id constant text := '<disposable-branch-id>';
BEGIN
  IF parent_id NOT LIKE 'br-%' OR child_id NOT LIKE 'br-%'
     OR parent_id = child_id
     OR current_setting('neon.branch_id', true) IS DISTINCT FROM child_id
  THEN
    RAISE EXCEPTION 'Expected an explicitly selected disposable Neon branch';
  END IF;
END
$target$;

-- Stop on a name collision, layout change, new reference or changed row count.
CREATE SCHEMA crm_archive;
REVOKE ALL ON SCHEMA crm_archive FROM PUBLIC;
LOCK TABLE public.analytics, public.bulk_upload_batches, public.notifications
  IN ACCESS EXCLUSIVE MODE NOWAIT;

DO $check$
DECLARE
  target oid;
  item record;
  actual bigint;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('analytics', 0, ARRAY['metric','value','scope_type','computed_at']),
    ('bulk_upload_batches', 1, ARRAY['campaign_id','uploaded_by','filename','duplicates']),
    ('notifications', 26, ARRAY['user_id','type','body','read_at'])
  ) AS expected(tbl, rows_expected, signature)
  LOOP
    target := to_regclass(format('public.%I', item.tbl));
    IF NOT EXISTS (SELECT FROM pg_class WHERE oid = target AND relkind = 'r'
                   AND NOT relispartition AND NOT relrowsecurity)
       OR NOT (item.signature <@ ARRAY(SELECT attname::text FROM pg_attribute
                     WHERE attrelid = target AND attnum > 0 AND NOT attisdropped))
       OR EXISTS (SELECT FROM pg_constraint WHERE confrelid = target AND contype = 'f')
       OR EXISTS (SELECT FROM pg_trigger WHERE tgrelid = target AND NOT tgisinternal)
       OR EXISTS (SELECT FROM pg_inherits WHERE inhrelid = target OR inhparent = target)
       OR EXISTS (SELECT FROM pg_depend WHERE refclassid = 'pg_class'::regclass
                   AND refobjid = target AND classid = 'pg_rewrite'::regclass)
    THEN
      RAISE EXCEPTION 'Review structure or dependencies for %', item.tbl;
    END IF;
    EXECUTE format('SELECT count(*) FROM public.%I', item.tbl) INTO actual;
    IF actual <> item.rows_expected THEN
      RAISE EXCEPTION 'Review changed row count for %', item.tbl;
    END IF;
  END LOOP;
END
$check$;

DO $links$
BEGIN
  IF (SELECT count(*) FROM public.leads l
        JOIN public.campaigns c ON c.id = l.campaign_id) <> 2
     OR (SELECT count(*) FROM public.bulk_upload_batches b
        JOIN public.campaigns c ON c.id = b.campaign_id) <> 1
  THEN
    RAISE EXCEPTION 'Review changed campaign links';
  END IF;
END
$links$;

ALTER TABLE public.analytics SET SCHEMA crm_archive;
ALTER TABLE public.bulk_upload_batches SET SCHEMA crm_archive;
ALTER TABLE public.notifications SET SCHEMA crm_archive;

SELECT (SELECT count(*) FROM crm_archive.analytics) AS analytics,
       (SELECT count(*) FROM crm_archive.bulk_upload_batches) AS uploads,
       (SELECT count(*) FROM crm_archive.notifications) AS alerts,
       (SELECT count(*) FROM public.leads l
          JOIN public.campaigns c ON c.id = l.campaign_id) AS linked_leads,
       (SELECT count(*) FROM crm_archive.bulk_upload_batches b
          JOIN public.campaigns c ON c.id = b.campaign_id) AS linked_uploads;

-- Exercise the reverse moves before undoing the entire rehearsal.
ALTER TABLE crm_archive.notifications SET SCHEMA public;
ALTER TABLE crm_archive.bulk_upload_batches SET SCHEMA public;
ALTER TABLE crm_archive.analytics SET SCHEMA public;
ROLLBACK;
