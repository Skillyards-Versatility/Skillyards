# CRM audit changes

18 December 2026   /   Skillyards   /   Compared with 1f73a74

[Original audit](CRM_AUDIT_2026-12-16.md) · [Release tracker](CRM_PRODUCTION_READINESS.md) · [Neon rehearsal](LEGACY_CRM_TABLES.md)

**Release decision**

Hold production. Staff can test core lead work locally. Several features remain unavailable, and the live database still uses older fields that can block writes.

**What staff will see**

The CRM checks the signed-in account. Representatives see their own leads and callbacks. Managers can also review duplicates, use the queue, manage counselling and import leads. Sample leads, alerts and scores were removed from the active screens.

**What changed when saving**

Website retries use a submission ID. Assignment checks team membership and capacity. Bulk changes and counselling updates save with their audit records, so a failed operation can roll back.

**What is paused**

CRM admissions, payments, seat changes, automated messaging, incentives, executive analytics, Copilot and end-of-day report submissions remain blocked. Some earlier code still exists behind these restrictions. The CRM payment webhook cannot record money.

**How to read this document**

The main inventory covers 79 files, with 16 in apps/crm and 63 in apps/api. A separate appendix covers 24 supporting files. Each row gives the file name under the indicated folder, the finding ID from the 16 December audit and what changed.

**Where to look**

Sections 2–3 cover CRM screens. Sections 4–8 cover the API and tests. Sections 9–10 cover related files. Section 11 lists verification results and the remaining release work.

## 2. CRM screens

Staff now see real results, clear error messages and controls appropriate to their role.

### Dashboard and daily work

Folder `apps/crm/src/app/(dashboard)/`

| File | Audit | What changed |
| --- | --- | --- |
| [`layout.jsx`](../../apps/crm/src/app/%28dashboard%29/layout.jsx) | S02, S03, Q03 | Blocks paused pages and direct links outside the user’s role. Limits the new-lead shortcut to managers. |
| [`page.jsx`](../../apps/crm/src/app/%28dashboard%29/page.jsx) | D02, L03 | Shows the permitted lead count and recent leads. Removes sample performance figures. |
| [`leads/page.jsx`](../../apps/crm/src/app/%28dashboard%29/leads/page.jsx) | L03, L04, R04 | Refreshes search results, clears stale selections and exports all filtered pages. Limits imports and bulk actions to managers. |
| [`leads/[id]/page.jsx`](../../apps/crm/src/app/%28dashboard%29/leads/%5Bid%5D/page.jsx) | A01, C01, F02 | Shows a missing lead clearly. Removes fake call evidence, enrolment and receipt actions. Warns when call or booking links are unavailable. |
| [`duplicates/page.jsx`](../../apps/crm/src/app/%28dashboard%29/duplicates/page.jsx) | L02, L03 | Shows actual reviews and lets a manager choose the phone or email match when they disagree. |
| [`queue/page.jsx`](../../apps/crm/src/app/%28dashboard%29/queue/page.jsx) | R01, R02 | Loads teams and queue entries from the API. Shows assignment failures and leaves leads unassigned when nobody qualifies. |
| [`follow-ups/page.jsx`](../../apps/crm/src/app/%28dashboard%29/follow-ups/page.jsx) | C03, C04, S03 | Shows real callbacks, reports save failures and sends a precise reschedule time. Only managers see the wider team option. |
| [`counselling/page.jsx`](../../apps/crm/src/app/%28dashboard%29/counselling/page.jsx) | C02, D03 | Uses saved sessions and filtered attendance totals. Removes misleading claims that the session already reduced daily targets. |

**Example**

If a manager selects two leads and then searches for a different pair, the previous selection clears. A bulk change cannot silently carry over to the first pair.

**Current limitation**

The lead page checks whether the database can link calls and counselling to a lead. If a link is missing, the page explains the gap and disables the affected action.

## 3. CRM access and forms

The API decides access. The screen uses those permissions to show the right actions.

### Sign-in and navigation

Folder `apps/crm/src/`

| File | Audit | What changed |
| --- | --- | --- |
| [`context/AuthContext.jsx`](../../apps/crm/src/context/AuthContext.jsx) | S02 | Checks the real account at startup, on return to the tab and after session expiry. Shows separate sign-in, denial and outage messages. |
| [`lib/permissions.js`](../../apps/crm/src/lib/permissions.js) | S02, S03 | Maps current roles to permitted pages. Managers get the queue, duplicate review and counselling screens. |
| [`components/layout/CrmHeader.jsx`](../../apps/crm/src/components/layout/CrmHeader.jsx) | S02, Q03 | Shows the signed-in user and role. Removes the sample persona switcher and fake alerts. Restricts New Lead to managers. |
| [`components/layout/CrmSidebar.jsx`](../../apps/crm/src/components/layout/CrmSidebar.jsx) | Q03 | Shows permitted navigation and removes fixed badge counts that looked like live figures. |
| [`lib/api.js`](../../apps/crm/src/lib/api.js) | S02, Q04 | Tells the app when the session expires. Removes duplicate cohort functions and retains batch aliases for existing callers. |

### Lead creation and CSV files

Folder `apps/crm/src/`

| File | Audit | What changed |
| --- | --- | --- |
| [`components/leads/NewLeadModal.jsx`](../../apps/crm/src/components/leads/NewLeadModal.jsx) | R01, R04 | Saves course interest and waits for a real lead ID. New manual leads start unassigned for review. |
| [`components/common/CsvImportModal.jsx`](../../apps/crm/src/components/common/CsvImportModal.jsx) | R04 | Keeps the original row numbers and requires the server to confirm how many leads were saved. |
| [`lib/csvImport.js`](../../apps/crm/src/lib/csvImport.js) | R04 | Prefers exact column names. An invalid row no longer makes a later valid phone number look like a duplicate. |

**Role decision to confirm**

Sales leads, counsellors, business development associates and telecallers currently have personal access. Confirm team-level access with sales operations before widening it.

## 4. API requests for daily work

These routes handle the account, lead list, ownership, bookings and callbacks. The API checks access even when someone opens a direct link.

### CRM routes

Folder `apps/api/src/app/api/crm/`

| File | Audit | What changed |
| --- | --- | --- |
| [`me/route.js`](../../apps/api/src/app/api/crm/me/route.js) | S02, S03 | Returns the current user and active CRM roles. Prevents caching of this personal response. |
| [`leads/route.js`](../../apps/api/src/app/api/crm/leads/route.js) | S03, L03 | Limits lists and counts by account. Reserves creation for managers. Returns a general error if the list query fails. |
| [`leads/[id]/route.js`](../../apps/api/src/app/api/crm/leads/%5Bid%5D/route.js) | B03, S03 | Passes the signed-in user’s scope to detail lookup. An unavailable lead returns 404. Only managers can edit. |
| [`leads/[id]/calls/route.js`](../../apps/api/src/app/api/crm/leads/%5Bid%5D/calls/route.js) | C01, S03 | Checks the lead ID and passes the current owner restriction into call logging. |
| [`leads/[id]/claim/route.js`](../../apps/api/src/app/api/crm/leads/%5Bid%5D/claim/route.js) | R02 | Returns a conflict response when the lead cannot be claimed. |
| [`leads/[id]/counselling/route.js`](../../apps/api/src/app/api/crm/leads/%5Bid%5D/counselling/route.js) | C01, C02 | Passes the actual lead ID to the shared CRM booking service. |
| [`leads/bulk/route.js`](../../apps/api/src/app/api/crm/leads/bulk/route.js) | L04, R03 | Checks up to 100 unique IDs. Saves the changes and history together or cancels the whole operation. |
| [`leads/import/route.js`](../../apps/api/src/app/api/crm/leads/import/route.js) | R04, F03 | Checks status and representative, retains course and reports saved, skipped and failed rows. Rejects conversion through lead import. |
| [`duplicates/route.js`](../../apps/api/src/app/api/crm/duplicates/route.js) | L02 | Supports viewing all review states as well as a single state. Pending reviews remain the default. |
| [`counselling/route.js`](../../apps/api/src/app/api/crm/counselling/route.js) | S03 | Restricts staff to their own session list. Only managers can create bookings. |
| [`follow-ups/route.js`](../../apps/api/src/app/api/crm/follow-ups/route.js) | S03, C03 | Limits company-wide callback requests to managers. |
| [`follow-ups/[id]/route.js`](../../apps/api/src/app/api/crm/follow-ups/%5Bid%5D/route.js) | S03, C03 | Routes completion and rescheduling through the service that checks ownership and saves the change history. |

## 5. How the API saves records

These files control how leads, enquiries, appointments and callbacks are matched, saved and counted.

### CRM rules and database queries

Folder `apps/api/src/modules/crm/`

| File | Audit | What changed |
| --- | --- | --- |
| [`crm.permissions.js`](../../apps/api/src/modules/crm/crm.permissions.js) | S02, S03 | Reads roles from the database on each request. Separates personal and manager access. Adds a shared rule for paused operations. |
| [`crm.ownership.js`](../../apps/api/src/modules/crm/crm.ownership.js) | R02, R03 | New file. Checks active team membership and a limit of 50 active leads before assigning work. |
| [`crm.assignment.repository.js`](../../apps/api/src/modules/crm/crm.assignment.repository.js) | R01, R02 | Reads the real sales roster and filters out closed or merged queue entries. |
| [`crm.assignment.service.js`](../../apps/api/src/modules/crm/crm.assignment.service.js) | R01, R02 | Checks the lead version, ownership and capacity together. Records who claimed or assigned it. |
| [`crm.intake.repository.js`](../../apps/api/src/modules/crm/crm.intake.repository.js) | L01, L02 | Lets enquiry, matching, review and retry records share a database transaction. |
| [`crm.intake.service.js`](../../apps/api/src/modules/crm/crm.intake.service.js) | L01, L02 | Prevents repeat submissions from creating extra records. Keeps conflicting matches separate until review and updates the actual enquiry. |
| [`crm.lead.repository.js`](../../apps/api/src/modules/crm/crm.lead.repository.js) | B04, C01, Q02 | Reads either course field, checks activity links, matches history by lead ID and stores structured audit details. |
| [`crm.lead.service.js`](../../apps/api/src/modules/crm/crm.lead.service.js) | S03, C04 | Applies owner checks, validates call times and durations, and preserves a new lead’s stage after a missed call. |
| [`crm.counselling.repository.js`](../../apps/api/src/modules/crm/crm.counselling.repository.js) | C01, D03 | Links by lead ID and applies the same filters to lists and counts. Counts each enrolled session once. |
| [`crm.counselling.service.js`](../../apps/api/src/modules/crm/crm.counselling.service.js) | C02 | Saves booking changes with related lead and audit updates. Returns the saved result after successful changes. |
| [`crm.followup.repository.js`](../../apps/api/src/modules/crm/crm.followup.repository.js) | C01, C03 | Links tasks by lead ID. For staff, checks both the original caller and current lead owner before a task change. |
| [`crm.followup.service.js`](../../apps/api/src/modules/crm/crm.followup.service.js) | C03, C04 | Groups callbacks by Indian Standard Time. Validates new times and records completions and reschedules. |
| [`crm.eod.service.js`](../../apps/api/src/modules/crm/crm.eod.service.js) | D04 | Uses Indian business dates, excludes training calls and avoids a misleading percentage for a zero target. |

## 6. Paused admissions and finance

These restrictions apply to CRM endpoints. Admin continues to use separate finance workflows. A paused action still needs implementation and testing.

### Admissions, payments and seats

Folder `apps/api/src/app/api/crm/`

| File | Audit | What changed |
| --- | --- | --- |
| [`admissions/route.js`](../../apps/api/src/app/api/crm/admissions/route.js) | F01, F02, F04 | Blocks listing and creating CRM admissions. A failed save must never produce a student or receipt on screen. |
| [`installments/route.js`](../../apps/api/src/app/api/crm/installments/route.js) | F05 | Blocks reading and creating CRM payment plans pending agreement with Admin balances. |
| [`installments/collect/route.js`](../../apps/api/src/app/api/crm/installments/collect/route.js) | F05 | Blocks recording collections until payment allocations reconcile with Admin. |
| [`installments/remind/route.js`](../../apps/api/src/app/api/crm/installments/remind/route.js) | F05, M01 | Blocks reminders that could use an incorrect balance or claim unverified delivery. |
| [`payments/route.js`](../../apps/api/src/app/api/crm/payments/route.js) | F02, F05 | Blocks the CRM payment list pending a verified source for transactions and receipts. |
| [`payments/generate-link/route.js`](../../apps/api/src/app/api/crm/payments/generate-link/route.js) | F06 | Blocks payment link creation until each request can be matched to a student and an expected amount. |
| [`payments/simulate-webhook/route.js`](../../apps/api/src/app/api/crm/payments/simulate-webhook/route.js) | F06, F07 | Blocks simulated payment events, including requests from managers. |
| [`webhooks/razorpay/route.js`](../../apps/api/src/app/api/crm/webhooks/razorpay/route.js) | F07 | Rejects invalid signatures with 400 when a secret is configured. Otherwise returns 503 and records no payment. |
| [`cohorts/route.js`](../../apps/api/src/app/api/crm/cohorts/route.js) | F08 | Pauses cohort listing and creation until the roster agrees with Admin. |
| [`cohorts/[id]/route.js`](../../apps/api/src/app/api/crm/cohorts/%5Bid%5D/route.js) | F08 | Pauses cohort details and student assignment. |
| [`cohorts/reserve/route.js`](../../apps/api/src/app/api/crm/cohorts/reserve/route.js) | F08 | Blocks simulated seat holds. Real reservations need capacity checks and expiry. |
| [`cohorts/transfer/route.js`](../../apps/api/src/app/api/crm/cohorts/transfer/route.js) | F08 | Blocks transfers until the original seat remains safe if the transfer fails. |

**Before deploying**

Identify outstanding CRM payment links and arrange reconciliation for pending provider events. The current webhook cannot confirm successful payment. Never use a screenshot or a simulated event as receipt evidence.

## 7. Paused reports and communication

The API blocks these operations even for managers. The end-of-day report list remains available to managers.

### Reporting, automation and sales tools

Folder `apps/api/src/app/api/crm/`

| File | Audit | What changed |
| --- | --- | --- |
| [`eod-reports/route.js`](../../apps/api/src/app/api/crm/eod-reports/route.js) | D01 | Blocks new CRM end-of-day submissions to protect Admin report fields. Manager reads remain available. |
| [`eod-reports/[id]/amend/route.js`](../../apps/api/src/app/api/crm/eod-reports/%5Bid%5D/amend/route.js) | D01 | Blocks amendments until concurrent edits and earlier versions are preserved. |
| [`analytics/route.js`](../../apps/api/src/app/api/crm/analytics/route.js) | D02 | Blocks reports that mix real figures with invented results. |
| [`routing/route.js`](../../apps/api/src/app/api/crm/routing/route.js) | R01 | Blocks the routing simulator. Automatic assignment still has a separate server-side path. |
| [`inbox/route.js`](../../apps/api/src/app/api/crm/inbox/route.js) | M04 | Blocks the sample conversation list. |
| [`inbox/[id]/route.js`](../../apps/api/src/app/api/crm/inbox/%5Bid%5D/route.js) | M01, M04 | Blocks thread reads and replies until messages and balances come from verified sources. |
| [`leads/[id]/outreach/route.js`](../../apps/api/src/app/api/crm/leads/%5Bid%5D/outreach/route.js) | M01 | Prevents a composer action from being treated as confirmed delivery. |
| [`cadences/route.js`](../../apps/api/src/app/api/crm/cadences/route.js) | M02 | Blocks listing and creating automated message sequences. |
| [`cadences/[id]/route.js`](../../apps/api/src/app/api/crm/cadences/%5Bid%5D/route.js) | M02 | Blocks sequence details and edits until execution and history survive restarts. |
| [`cadences/[id]/enroll/route.js`](../../apps/api/src/app/api/crm/cadences/%5Bid%5D/enroll/route.js) | M02 | Stops leads being enrolled in simulated sequences. |
| [`campaigns/route.js`](../../apps/api/src/app/api/crm/campaigns/route.js) | M03 | Blocks campaign lists and creation based on sample data. |
| [`campaigns/[id]/route.js`](../../apps/api/src/app/api/crm/campaigns/%5Bid%5D/route.js) | M03 | Blocks individual campaign reports and changes until results can be traced to real events. |
| [`incentives/route.js`](../../apps/api/src/app/api/crm/incentives/route.js) | M03 | Blocks incentive figures and approvals until payouts can be verified. |
| [`incentives/slabs/route.js`](../../apps/api/src/app/api/crm/incentives/slabs/route.js) | M03 | Blocks reading and changing commission rates kept only in memory. |
| [`chatbot/route.js`](../../apps/api/src/app/api/crm/chatbot/route.js) | A03 | Disables Copilot until answers use permitted data and the app clearly reports unavailable services. |

## 8. API security and tests

These changes also affect Admin sign-in, Website enquiries and the call recording service.

### Shared API code

Folder `apps/api/src/`

| File | Audit | What changed |
| --- | --- | --- |
| [`lib/auth.js`](../../apps/api/src/lib/auth.js) | S01, S02 | Requires a configured signing key to validate a session. Admin and API must share the key. |
| [`lib/middleware.js`](../../apps/api/src/lib/middleware.js) | B02, B03 | Waits for permission checks to finish. Supplies route IDs directly and keeps the older request format working. |
| [`lib/razorpay.js`](../../apps/api/src/lib/razorpay.js) | F06, F07 | Stops returning substitute payment links when setup or provider confirmation fails. Rejects missing secrets and malformed signatures. |
| [`modules/enquiries/enquiry.schema.js`](../../apps/api/src/modules/enquiries/enquiry.schema.js) | L01 | Accepts a submission ID and verifies its format. |
| [`modules/enquiries/enquiry.service.js`](../../apps/api/src/modules/enquiries/enquiry.service.js) | L01 | Verifies the CAPTCHA, passes the ID to intake and skips repeat email notifications on a replay. |

### Call recordings

Folder `apps/api/src/app/api/telephony/`

| File | Audit | What changed |
| --- | --- | --- |
| [`audit/route.js`](../../apps/api/src/app/api/telephony/audit/route.js) | S04, A02 | Checks current access and the stored recording. Returns success only after the worker accepts the job. |
| [`playback/route.js`](../../apps/api/src/app/api/telephony/playback/route.js) | S04, A01 | Looks up the recording by call ID, checks access and tells browsers to avoid caching the audio. |
| [`presign/route.js`](../../apps/api/src/app/api/telephony/presign/route.js) | S01, S04 | Requires the configured call tracker secret before issuing an upload link. |
| [`upload/route.js`](../../apps/api/src/app/api/telephony/upload/route.js) | S01, A02 | Requires the tracker secret. Records a failed analysis request separately from a successful audio upload. |
| [`gsm-callback/route.js`](../../apps/api/src/app/api/telephony/gsm-callback/route.js) | S01, S04 | Requires the tracker secret and checks the recording path against the telecaller. |

### Automated checks

Folder `apps/api/`

| File | Audit | What changed |
| --- | --- | --- |
| [`test/crm.test.mjs`](../../apps/api/test/crm.test.mjs) | B04, Q02 | New file. Runs 14 isolated tests for database upgrades, access, lead work, callbacks, bookings, CSV, reporting, recording access and blocked routes. |

## 9. Related changes in other apps

These supporting changes explain why testing CRM also involves Admin, the Website and the call analysis worker.

### Admin, Website and AI

Folder `apps/`

| File | Audit | What changed |
| --- | --- | --- |
| [`admin/src/lib/auth.js`](../../apps/admin/src/lib/auth.js) | S01, S02 | Requires a configured key to sign Admin sessions. Missing keys now prevent sign-in. |
| [`admin/src/actions/calls.js`](../../apps/admin/src/actions/calls.js) | S04, A02 | Checks current roles for call operations, validates recording paths and marks failed analysis requests. |
| [`admin/src/app/(authenticated)/calls/calls-client.js`](../../apps/admin/src/app/%28authenticated%29/calls/calls-client.js) | A01, C04 | Requests playback with the call ID and session. Uses the recorded overall score and displays more call outcomes correctly. |
| [`admin/src/app/(authenticated)/eod/page.js`](../../apps/admin/src/app/%28authenticated%29/eod/page.js) | Q03 | Shows an unavailable message when reporting is disabled, avoiding a redirect loop. |
| [`website/src/components/ContactForm.jsx`](../../apps/website/src/components/ContactForm.jsx) | L01 | Reuses the same submission ID when retrying an unchanged form. |
| [`ai-service/src/server.js`](../../apps/ai-service/src/server.js) | S04, A02 | Requires the internal service key and retrieves the stored recording for the supplied call ID. |
| [`ai-service/src/call-analyzer.js`](../../apps/ai-service/src/call-analyzer.js) | C03, A02 | Sends the file address and audio format for large recordings. Keeps AI results separate from staff notes and callback times. |

### Project setup and local testing

| File | Audit | What changed |
| --- | --- | --- |
| [`package.json`](../../package.json) | Q04 | Starts Admin and CRM with the other development apps and adds the CRM test command and local test database dependency. |
| [`package-lock.json`](../../package-lock.json) | Q04 | Records the CRM workspace and exact dependency versions for repeatable installs. |
| [`docs/test-telemetry.js`](../../docs/test-telemetry.js) | S01 | Removes the embedded database connection and credentials. Uses explicit test inputs and targets localhost. |

**Local configuration only**

The ignored files apps/admin/.env.development.local and apps/api/.env.development.local share a development signing key. These private files are excluded from the source totals. Never copy local secrets into documentation or production.

## 10. Related database files

These are changes to database code in the workspace. The production schema has not been upgraded by this work.

### Database package

Folder `packages/db/`

| File | Audit | What changed |
| --- | --- | --- |
| [`package.json`](../../packages/db/package.json) | B01, S04 | Exposes the shared schema and recording helpers so the API can import them. |
| [`src/callRecordings.js`](../../packages/db/src/callRecordings.js) | S04, A02 | New file. Centralizes role checks, recording ownership checks and requests to the analysis worker. |
| [`src/schema/leads.js`](../../packages/db/src/schema/leads.js) | B04, R04 | Adds course interest to the lead model. |
| [`src/schema/followUps.js`](../../packages/db/src/schema/followUps.js) | B04, C01 | Adds an optional lead ID to call and callback records. |
| [`src/schema/counsellingSessions.js`](../../packages/db/src/schema/counsellingSessions.js) | B04, C01 | Adds an optional lead ID to bookings. |
| [`src/run-migration-0015.js`](../../packages/db/src/run-migration-0015.js) | S01 | Requires the configured database address and removes the embedded connection string. |
| [`src/run-migration-batches.js`](../../packages/db/src/run-migration-batches.js) | S01 | Removes the embedded database connection from the batch migration. |
| [`src/run-migration-laptop-opted-at.js`](../../packages/db/src/run-migration-laptop-opted-at.js) | S01 | Removes the embedded database connection from the laptop migration. |
| [`src/run-migration-0027.js`](../../packages/db/src/run-migration-0027.js) | B04 | Ensures older name, phone and email fields exist before copying data. |

### Migration history

Folder `packages/db/migrations/`

| File | Audit | What changed |
| --- | --- | --- |
| [`0014_nasty_proemial_gods.sql`](../../packages/db/migrations/0014_nasty_proemial_gods.sql) | B04 | Creates the employee table if needed before an older migration refers to it. |
| [`0020_noisy_raider.sql`](../../packages/db/migrations/0020_noisy_raider.sql) | B04 | Restores the missing SQL step referenced by the migration journal. |
| [`0028_crm_columns.sql`](../../packages/db/migrations/0028_crm_columns.sql) | B04, C01 | Adds missing contact, course, booking, lead link and last-seen fields. Allows a blank database value for full_name. |
| [`meta/_journal.json`](../../packages/db/migrations/meta/_journal.json) | B04 | Registers migration 0028 in the ordered list of changes. |
| [`meta/0028_snapshot.json`](../../packages/db/migrations/meta/0028_snapshot.json) | B04 | New file. Records the resulting schema for the migration tool. |

**Upgrade caution**

Compare the actual database with the journal before applying any changes. Replaying the older files on production could conflict with existing objects.

## 11. What passed and what remains

All 43 audit findings are accounted for. The readiness tracker lists 9 local fixes, 19 partial fixes, 14 held findings and 1 open finding. No feature has full production clearance.

**Local checks**

All 14 tests passed with npm run test:crm. The suite uses an isolated PostgreSQL-compatible database with simulated sign-in and rate limiting. It exercises 29 migration steps and older lead columns. Earlier CRM, API, Admin and Website builds passed. Browser checks used simulated API responses.

**New Leads error**

The production database lacked enquiry_course. The corrected list query and count passed a read-only check with the New filter, page 1 and 50 rows. Detail lookup also passed with a missing test ID. This check did not exercise real customer writes.

**1   Protect access and recordings**

Rotate exposed credentials, review recording retention and confirm real account expiry and role changes. Test recording playback and the analysis worker with authorized test data.

**2   Resolve database differences**

The older database requires name and phone, uses different lead stages and lacks two activity links. Migration 0028 alone does not resolve every conflict. Rehearse the upgrade and restore on a separate copy before testing new leads, bookings and calls.

**3   Verify Admin and CRM together**

Q01 remains open. Admin enquiry edits still need contact matching and refresh across workers. Test the same person through Website submission, assignment, call, callback and counselling in both apps.

**4   Reopen paused features separately**

Start with confirmed students, payments and receipts. Verify that retries never duplicate money or enrolment. Test seat counts, end-of-day reports, messaging and AI against saved records before restoring them.

**Separate database cleanup**

The crm-cleanup-test branch rehearsal temporarily moved three legacy tables and rolled back. All 29 checked tables matched. This did not apply migration 0028 or verify Admin screens while the tables were archived. Production tables remain in place.
