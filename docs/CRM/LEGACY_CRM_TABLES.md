# Legacy CRM tables on Neon

Inventory checked 18 December 2026, 12:18–12:20 IST. Admin and API in this checkout point to the same Neon database. The Neon branch listing subsequently confirmed that the configured source is the default branch named `production`. All source checks used read-only transactions. Counts below came from exact aggregates. The [catalog query](LEGACY_CRM_TABLES.sql) returns estimates and dependency metadata.

## Neon branch rehearsal · 18 December 2026, 12:44 IST

**Passed on the child branch. Production unchanged by this work.**

- Created `crm-cleanup-test` (`br-fancy-bird-ae3no2zq`) from `production` (`br-patient-voice-ae2pe5w0`) at parent LSN `0/30978A98`. Verified parentage through Neon and checked the child project, branch and database `neondb` inside the dedicated PostgreSQL session before the move.
- Ran the [rehearsal](LEGACY_CRM_REHEARSAL.sql) on the child only. The temporary archive contained 0 analytics rows, 1 upload and 26 notifications. Both lead links and the upload link to campaigns survived.
- Compared table identifiers, exact counts and order-independent fingerprints of all rows before, during and after the move. All 29 tables matched at each check. Coverage included users, students, payments, payment allocations, plans, installments, batches, calls, call analyses, counselling, enquiries, EOD reports, leads, campaigns, CRM roles, sales teams and memberships, CRM audit events, all eight employee and attendance tables and the three archive candidates.
- Reversed all three moves and confirmed PostgreSQL returned `ROLLBACK`. The child has all three tables in `public` again and no `crm_archive` schema. The branch remains available for testing.
- The source postflight confirmed unchanged candidate counts, campaign links and dependency checks, with no archive schema. No app configuration changed.

**Before any production move** — verify backup restoration, check external consumers and run the separate application trial in steps 4–5 below. The database rehearsal did not exercise browser sessions or provider integrations. Production cleanup requires separate approval.

## Original CRM

The historical migration at `2742e26`, `packages/db/migrations/0012_brief_silhouette.sql`, introduced six tables. Four lack direct readers or writers in the current checkout. This does not rule out external consumers or older deployed services.

| Public table | Rows | Decision and evidence |
| --- | ---: | --- |
| `analytics` | 0 | First retirement candidate. No foreign keys, dependent views or custom triggers found. Check scheduled reports and external consumers first. |
| `bulk_upload_batches` | 1 | Preserve import history. The batch references a campaign. Archive before retiring the old importer. |
| `notifications` | 26 | Review for archival. The historical SLA worker and notification API used this table. Check deployed jobs first. |
| `campaigns` | 2 | Keep. Two leads reference two distinct campaigns. One upload batch also references a campaign. Deleting campaign rows would clear these links through ON DELETE SET NULL. |
| `leads` | 11 | Keep. Both legacy and current columns exist. Preserve original attribution through migration. |
| `follow_ups` | 4,571 | Keep. Current telephony layout, linked to users and call analyses. |

Existing campaign, notification and upload rows all have creation dates of 30 May 2026 IST. Creation timestamps alone cannot establish the last read or update.

## Separate NeoDove and attendance history

No declared foreign keys, dependent views or custom triggers appeared on the eight tables below. Aggregate joins verified relationships through matching IDs. Keep these records together until the integration owner verifies retention, exports and external jobs.

| Public table | Rows | Observed relationships |
| --- | ---: | --- |
| `employees` | 7 | All seven have active NeoDove mappings. None matched current users by ID or trimmed, case-insensitive email. |
| `neodove_user_mappings` | 7 | All seven reference employees. Active flags alone cannot prove ongoing use. |
| `ingestion_runs` | 52 | Latest recorded start on 7 May 2026. |
| `raw_call_records` | 103 | All match both an employee and an ingestion run. Latest creation on 6 May. |
| `kra_policies` | 1 | Linked to employee evaluations. |
| `kra_evaluations` | 335 | All match an employee and a policy. Latest evaluation on 6 May. |
| `attendance_records` | 35 | All match an employee and an evaluation. Latest update on 6 May. |
| `audit_logs` | 63 | All match an employee, ingestion run or attendance record. Latest creation on 7 May. Separate from `crm_audit_events`. |

No tables or rows were changed. Only `analytics` was empty among the reviewed tables. No table has been cleared for deletion.

## Recommended cleanup sequence

**Goal** — Keep the working schema easy to navigate while retaining history and a tested way back. No live change has been made.

1. Confirm which Neon project, branch and database serve production Admin. Check deployed API and Admin versions, old SLA workers, imports, scheduled jobs, reports and external clients for use of the three candidates. Check for hardcoded public table names and queries that rely on the default search path. Admin EOD analytics currently reads `eod_reports` and `users` in `apps/api/src/app/api/eod/analytics/route.js`.
2. Verify the recovery point and successfully restore an access-controlled backup to an isolated environment. Rehearse on an [isolated Neon branch](https://neon.com/docs/introduction/branching). Keep email, payments, telephony and scheduled jobs disconnected from live providers. Use a dedicated connection, stop on error and close the session if an error interrupts the transaction.
3. Verify the new branch’s parent against the Admin source. In a working copy of the [rollback-only rehearsal](LEGACY_CRM_REHEARSAL.sql), replace `<admin-branch-id>` and `<disposable-branch-id>` with the verified IDs. Run the entire script on the disposable branch only. The template rejects missing or mismatched branch IDs before it takes table locks. The script takes locks and moves three tables temporarily. It expects 0 analytics rows, 1 upload, 26 notifications, 2 linked leads and 1 linked upload. Reinvestigate any difference. Keep this script outside automated migrations.
4. For a separate application trial on the branch, use reviewed [PostgreSQL schema moves](https://www.postgresql.org/docs/current/sql-altertable.html) to leave the three tables in a restricted `crm_archive` schema. Start with `analytics`, then `bulk_upload_batches`, then `notifications`. Keep the archive out of application search paths. Check permissions and existing foreign keys. The move preserves references to users and campaigns, including delete actions. Maintain an independent backup because a schema move alone cannot freeze historical data.
5. Compare before and after snapshots of student IDs, balances by student, payment references, allocations, receipt numbers, users and roles, batches, calls, counselling, enquiries and EOD totals. Verify Admin login, student lookup, fees, receipt viewing, calls and EOD. Exercise CRM list and detail with manager and rep accounts. Compare with the baseline so existing CRM schema issues stay separate from cleanup. Reverse each move on the branch and rerun checks.
6. Only after explicit approval of the target and tested change, schedule the live moves one at a time. Stop on lock contention, unexpected activity, missing relations, permission errors or any Admin mismatch. Roll back an open transaction. For a committed move, ensure the old name is still free, move the same table back to `public` and repeat the checks. Never overwrite a new table or restore the whole shared database over newer Admin transactions to undo a schema move.
7. Review the next scheduled reporting and import cycles before considering permanent removal. Require separate approval, retention review and a tested restore. Preserve `campaigns`, all eight employee and attendance tables, shared CRM tables and legacy columns throughout this cleanup. Do not use automated schema synchronization or cascading deletes to clear clutter.

**Local test evidence** — PGlite with the original CRM migration and synthetic records passed forward and reverse moves, campaign joins and transaction rollback. Fixture snapshots of users, students, payments, leads, campaigns and the three candidates were unchanged afterward. Missing or mismatched branch IDs, changed campaign links, added rows, an inbound foreign key and a dependent view each stopped the rehearsal in simulation.
