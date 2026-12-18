-- Legacy CRM inventory, 18 December 2026. Read-only PostgreSQL catalog query.
-- Source: git show 2742e26:packages/db/migrations/0012_brief_silhouette.sql
-- Compare public tables with the old CRM layout. A partial match may be an
-- unrelated table or a later revision. Row estimates may be stale or unknown.
-- No candidate is cleared for deletion. Verify external reports, scheduled
-- jobs, deployed versions and data retention separately.

WITH inventory (table_name, assessment, signature) AS (
  VALUES
    ('analytics', 'Review old metrics cache', ARRAY['metric','value','scope_type','computed_at']),
    ('bulk_upload_batches', 'Review import history', ARRAY['campaign_id','uploaded_by','filename','duplicates']),
    ('notifications', 'Review old SLA worker and alerts', ARRAY['user_id','type','body','read_at']),
    ('campaigns', 'Review attribution and inbound references', ARRAY['managed_by','platform','budget','utm_campaign']),
    ('leads', 'Keep current CRM table', ARRAY['program_interest','campaign_id','assigned_to','converted_to_student_id']),
    ('follow_ups', 'Keep current calling and callback table', ARRAY['logged_by','next_follow_up_at','status_after','call_duration_seconds']),
    ('employees', 'Separate legacy telephony review, see migration 0016', ARRAY['id','name','email','role'])
), objects AS (
  SELECT i.*, c.oid, c.relkind, c.reltuples, c.relrowsecurity
  FROM inventory i
  LEFT JOIN pg_catalog.pg_class c
    ON c.relnamespace = to_regnamespace('public') AND c.relname = i.table_name
)
SELECT o.table_name, o.assessment,
  CASE
    WHEN o.oid IS NULL THEN 'absent'
    WHEN o.relkind NOT IN ('r', 'p') THEN 'different object type'
    WHEN o.signature <@ ARRAY(
      SELECT a.attname::text FROM pg_catalog.pg_attribute a
      WHERE a.attrelid = o.oid AND a.attnum > 0 AND NOT a.attisdropped
    ) THEN 'matches historical columns'
    ELSE 'different layout'
  END AS catalog_result,
  NULLIF(o.reltuples, -1)::bigint AS estimated_rows,
  o.relrowsecurity AS row_security,
  ARRAY(
    SELECT format('%s: %s', f.conrelid::regclass, f.conname)
    FROM pg_catalog.pg_constraint f
    WHERE f.contype = 'f' AND f.confrelid = o.oid ORDER BY 1
  ) AS referenced_by,
  ARRAY(
    SELECT format('%s: %s', f.confrelid::regclass, f.conname)
    FROM pg_catalog.pg_constraint f
    WHERE f.contype = 'f' AND f.conrelid = o.oid ORDER BY 1
  ) AS references_to,
  ARRAY(
    SELECT DISTINCT r.ev_class::regclass::text
    FROM pg_catalog.pg_depend d
    JOIN pg_catalog.pg_rewrite r ON r.oid = d.objid
    WHERE d.classid = 'pg_rewrite'::regclass AND d.refclassid = 'pg_class'::regclass
      AND d.refobjid = o.oid AND r.ev_class <> o.oid ORDER BY 1
  ) AS dependent_views,
  ARRAY(
    SELECT tgname FROM pg_catalog.pg_trigger t
    WHERE t.tgrelid = o.oid AND NOT t.tgisinternal ORDER BY 1
  ) AS custom_triggers
FROM objects o ORDER BY o.table_name;
