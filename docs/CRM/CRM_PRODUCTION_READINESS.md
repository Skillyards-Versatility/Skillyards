# CRM production readiness · 18 December 2026

**Hold production. 0 of 17 features cleared.** This tracks local changes against the [16 December audit](CRM_AUDIT_2026-12-16.md). The audit remains the original evidence. No deployment or shared database writes occurred. Local Admin and API use a shared development signing key. Rotation of exposed credentials remains pending.

**First action for Operations** — rotate the exposed database and telephony credentials, update all consumers and verify the old credentials fail. Removing literals leaves earlier copies in history. Review access logs and the tracked audio file with the data owner.

## Release decisions by feature

Every row needs the shared release checks below. **Limited** means a subset can be tested locally. **Paused** means the CRM entry point is blocked. Some implementation and sample data remain behind those controls. The decisions apply to this checkout only.

| Feature | Ready? | Working locally or reason for pause | Next proof required |
| --- | --- | --- | --- |
| Sign-in and personas | No · Limited | Current DB grants replace browser roles. No sample account. | Exercise Admin sign-in, logout, expiry, role removal and account switch in two browsers. |
| Dashboard and alerts | No · Limited | Scoped lead total and recent leads. Seeded badges and alerts removed. | Match counts for empty, rep and manager accounts. Add authorized due-task alerts. |
| Leads and detail | No · Limited | Scoped list, search, detail and call logging. Legacy activity may lack links. | Trace Website submission to the same lead in both apps, including retries and reassignment. |
| CSV and export | No · Limited | Manager import checks owner and row failures. Export fetches filtered pages. | Reconcile 51+ rows across pages, duplicate contacts, concurrent changes and failures. |
| Call queue and teams | No · Limited | Manager queue. Transactional claims check eligibility and capacity. | Race two real connections for one lead and the last available slot. Verify one winner and history. |
| Routing and SLA | No · Paused | Automatic assignment remains separate from the disabled policy simulator. | Persist shared rules, use actual assignment timestamps and run one overdue escalation per eligible lead. |
| Duplicate reviews | No · Limited | Manager can link or separate a disputed enquiry. Arbitrary merges disabled. | Resolve split phone and email matches in two sessions. Verify both histories and safe reversal. |
| Calls and follow-ups | No · Limited | New CRM calls carry lead IDs. Callbacks still share call storage. | Link Admin and device activity, preserve notes after AI and test task transfer after reassignment. |
| Counselling | No · Limited | Manager UI, transactional booking changes, filtered attendance. Admin uses separate logic. | Verify both apps after each edit and cancellation. Confirm follow-up creation and pagination over 100 sessions. |
| Admissions and receipts | No · Paused | Failed or simulated financial operations cannot produce CRM receipts through the enabled screens. | Create one Admin student and issue a receipt from one verified transaction after retries. |
| Installments and Razorpay | No · Paused | CRM creation, collection, reminder and simulation routes closed. Webhook processing suspended. | Reconcile existing links first. Test signed duplicate, partial, mismatched and out-of-order payments against the ledger. |
| Cohorts and batches | No · Paused | No reliable seat reservation or transfer shared with Admin. | Race the last seat, release expired holds and reconcile a transfer in both rosters. |
| Inbox and outreach | No · Paused | No dependable delivery history or balance source. | Persist real threads, consent and provider events. Distinguish a draft from confirmed delivery. |
| Cadences | No · Paused | Simulated execution lacks a durable scheduler. | Restart mid-step, retry safely and cancel on opt-out or reply. |
| Campaigns and incentives | No · Paused | Seeded figures and approvals lack source records. | Recompute attribution and payouts from reconciled events. Verify approval roles and reversals. |
| Analytics | No · Paused | Executive metrics lack measured sources. | Reconcile scoped funnel totals, dates and empty periods against a known dataset. |
| Copilot and call analysis | No · Paused in CRM | Synthetic evidence removed. Admin analysis still depends on an in-memory queue. | Verify authorized audio, retry and restart recovery, evidence and scoped answers before pilot. |

## Shared release checks

1. **Operations** — finish credential rotation and review recording retention. Configure `JWT_SECRET` consistently for Admin and API, `CALL_TRACKER_SECRET` for telephony consumers, and `AI_SERVICE_API_KEY` across Admin, API and worker. Check `DATABASE_URL` for migration jobs. Keep values out of logs and source control. Confirm authentication still works after rollout.
2. **Database** — compare an isolated copy of the deployed schema and migration history against the journal. The fresh install path repairs the employees prerequisite in 0014 and restores the missing journal file for 0020. Use journal order. Several alternative SQL files exist. Never blindly replay historical migrations. Back up first and rehearse restore. Verify column types, nullability, constraints and existing rows before and after applying `packages/db/migrations/0028_crm_columns.sql` on staging. It relaxes `leads.full_name`, adds contact, course and booking fields, nullable activity links and user last-seen time. Confirm existing readers work before deploying dependent apps. Leave ambiguous legacy links for review.
3. **Finance** — check for existing CRM links, webhook consumers and pending payments before any rollout. Arrange an alternate reconciliation path and pause new CRM collections first. The local webhook rejects invalid signatures with HTTP 400 when configured and otherwise returns 503 without posting or acknowledging payments. Track outstanding events through settlement. Admin finance remains separate.
4. **Access** — confirm the provisional permission choices with sales operations. ADMIN, MANAGER, crm_admin and sales_manager receive CRM manager access. SALES, sales_lead, counsellor, bda and telecaller receive personal scope. The latter see dashboard, their leads and follow-ups. The API restricts counselling lists to their sessions. Queue, duplicate review, counselling UI, CSV, bulk edits and lead management require a manager. Recording permissions use separate Admin roles. Exercise direct URLs and APIs with missing, revoked, unrelated, owner and manager identities.
5. **Acceptance** — run Website → lead → assignment → call → callback → counselling across two browsers and Admin. Compare IDs, ownership, timestamps and audit entries after reload, duplicate requests, network loss and rollback. Reopen each paused workflow separately after its checks pass. Complete the journey through student, payment, receipt and EOD in staging before approving the full release.

## Fix order and exit tests

Work down each group in order. **Local** means a code change addresses the finding with local evidence. **Partial** means implementation work remains. **Held** means access is restricted while the underlying defect remains. **Open** means work has yet to start. Record the environment, test result and reviewer before advancing a finding to production clearance.

### 1. Exposure and financial containment · Operations and finance

| Audit ID | State | Change and next check |
| --- | --- | --- |
| S01 | Partial | Removed embedded credentials and unsafe defaults. Telemetry uses explicit test inputs and localhost. Rotate, inspect history and logs, review recording consent and enable secret scanning. |
| S04 | Partial | Recording lookup uses stored call ID, validated owner path and current role. Worker requires internal authentication. Test denied and permitted playback and audit dispatch with private staging storage. |
| F01 | Held | CRM admissions closed. Implement an idempotent Admin handoff. A failed write must leave the lead unchanged and show a retryable failure. |
| F02 | Held | Receipt actions removed from active CRM screens. Require an authorized ledger payment ID and verify amount, student and receipt number after reload. |
| F03 | Partial | Lead import rejects conversion. Remove financial defaults from legacy admission imports and prove missing amounts, zero and invalid payment references generate no payment. |
| F06 | Held | Link generation and simulation closed. Restore real links only after storing provider ID, expected amount, currency, student and expiry. Test provider errors without producing a link. |

### 2. Application foundation · Platform and API

| Audit ID | State | Change and next check |
| --- | --- | --- |
| B01 | Local | Exposed DB schema subpath. Four builds passed. Repeat from a clean install and submit the Website form through the real API in staging. |
| B02 | Local | Both protected-route signatures await policies. Repeat allow and deny cases through signed Admin sessions and existing non-CRM handlers. |
| B03 | Local | Handlers receive resolved parameters and retain nested context. Check lead edits, callbacks and Admin receipt lookup with real routing. |
| B04 | Local | Fresh journal and upgrade fixture pass locally. Rehearse staging upgrade and restore, then insert and read a lead and booking. |
| S02 | Partial | Removed persona switching and fake identity. Verify logout, stale browser storage, account changes and service outage with real cookies. |
| S03 | Partial | Current grants, owner checks and manager restrictions applied. Approve team boundaries and test each role against lists, totals, detail, writes and exports. |
| Q03 | Partial | Removed fake alerts and fixed disabled Admin EOD navigation. Exercise each flag and add real scoped alerts with empty-account checks. |
| Q04 | Local | Root dev script includes Admin and CRM. Removed duplicate client methods. Verify aggregate startup on free ports and retire redundant batch aliases after checking consumers. |

### 3. Lead lifecycle · CRM and sales operations

| Audit ID | State | Change and next check |
| --- | --- | --- |
| L01 | Partial | Website retries reuse a submission ID. Intake locks contacts and writes lead, enquiry, review and audit together. Unify staff and CSV matching. Race retries and verify one notification and assignment. |
| L02 | Partial | Review locks the disputed record and links the enquiry or creates a separate lead. Verify split matches and implement reviewed merge, history preservation and reversal. |
| L03 | Local | Active pages show empty, unavailable or missing states. Check every reactivated page for fixture fallbacks before reopening. |
| L04 | Local | Search refetches and clears stale selection. Equal-size search changes passed in Chrome. Repeat across pages with a delayed response and verify exact changed IDs. |
| R01 | Partial | Removed synthetic assignment IDs. Manual creation leaves leads pending assignment. Validate real roster and use one persisted policy across entry points. |
| R02 | Partial | Lock lead and recipient, check version and cap active work at 50. Verify concurrent last-slot claims on PostgreSQL and confirm the capacity policy. |
| R03 | Partial | Shared eligibility and transactional bulk validation. Confirm inactive membership, closed leads, mixed invalid IDs and rollback leave counts and audits correct. |
| R04 | Partial | Exact CSV headers win, invalid rows do not reserve contacts, course retained, filtered export paged. Verify stable exports under concurrent edits and bounded large imports. |
| Q01 | Open | Route Admin contact corrections through matching. Invalidate stale cache across workers and verify a changed phone preserves the correct relationship. |
| Q02 | Partial | Core mutations store audit objects transactionally. Standardize remaining writers, group workloads and bound CSV and payment lookups. Measure queries with a large fixture. |

### 4. Activity and reporting · CRM and Admin

| Audit ID | State | Change and next check |
| --- | --- | --- |
| C01 | Partial | CRM call and lead booking links use IDs. Add Admin and GSM writers and review legacy links. Shared phone numbers must never combine histories. |
| C02 | Local | Booking mutations return committed results. Audit failure rolls back changes. Repeat from both apps using one shared service. |
| C03 | Partial | AI no longer overwrites human notes or schedules. Separate callback tasks from analysis and create one task for a counselling follow-up. Test reassignment and retries. |
| C04 | Partial | Missed calls preserve stage, zero duration survives, negative duration rejected. Validate device outcomes, callback time and Admin scores against the same fixtures. |
| D03 | Local | Attendance uses filtered, disjoint completed and enrolled counts. Verify one enrolled session counts once in both apps on the same business date. |
| D04 | Partial | CRM uses IST day boundaries, excludes training and handles zero targets. Compare Admin and CRM around midnight, leave and holiday cases. |
| D01 | Held | CRM EOD submissions and amendments closed. Add shared versioned reports, reject stale updates and preserve both apps’ fields after simultaneous edits. |
| D02 | Held | Demo executive metrics disabled. Define event sources and reconcile scoped totals and denominators including empty periods. |

### 5. Student, ledger and roster · Admin and finance

Resolve the held admission, receipt, import and payment-link findings from group 1 alongside these steps.

| Audit ID | State | Change and next check |
| --- | --- | --- |
| F04 | Held | Require an explicit Admin enrolment milestone tied to one student and lead. Replaying admission must return the same student. |
| F05 | Held | Share plan and allocation records with Admin. Check partial payments, overpayments, reversals and outstanding balances on both sides. |
| F07 | Held | Persist signed provider events and reconcile against stored intents in one transaction. Replay and reorder events. Verify exactly one allocation and auditable failures. |
| F08 | Held | Reserve real seats with expiry and locking. Verify failed transfers keep the original seat and both apps agree after success. |

### 6. Messaging and AI · Growth and platform

| Audit ID | State | Change and next check |
| --- | --- | --- |
| M04 | Held | Load scoped threads and ledger balances by ID. Check pagination, empty accounts and reassignment. |
| M01 | Held | Save drafts separately from delivery events. Verify consent, opt-out and failed sends. Opening a composer must never count as delivery. |
| M02 | Held | Persist enrolment, execution state and retry keys. Restart a worker mid-step and confirm no duplicate send. |
| M03 | Held | Replace seeded ROI and payouts with attributable events and authorized approval history. Verify refunds and reversals. |
| A01 | Partial | Removed simulated playback and analysis from lead detail. Show real authorized call evidence with unavailable states for missing recordings. |
| A02 | Partial | Large audio uses URI and MIME type. Dispatch checks worker acceptance. Add durable deduplicated jobs, retry limits and visible failures. Test below and above 10 MB, provider failure and restart. |
| A03 | Held | Copilot closed. Restrict grounding to authorized measured data. Verify valid links and distinct empty, offline and model responses. |

## Follow-up · New leads returned HTTP 500

The configured database returned PostgreSQL 42703 for `leads.enquiry_course`. It has `program_interest` instead and lacks `follow_ups.lead_id` and `counselling_sessions.lead_id`. List and detail reads now prefer `enquiry_course`, use legacy course data where present and skip unavailable activity links. Lead detail disables affected controls and shows a notice. No phone matching was added.

The database also requires legacy `leads.name` and `leads.phone` values and uses a `lead_status` enum with different stages. **Migration 0028 alone cannot clear this database for writes.** Rehearse the upgrade on an isolated copy. First reconcile required contact fields, enum mappings and existing consumers. Test manual creation, Website intake, CSV, queue eligibility, stage changes and linked activity before releasing writes.

## Verification record

- `npm run test:crm` on Node 24 passed 14 tests in `apps/api/test/crm.test.mjs`. PGlite ran 29 journal entries including a pre-existing lead and a second application of 0028. The harness substitutes the DB client, authentication context and rate limiter. It cannot prove live cookie behavior, independent database connections or production migration compatibility.
- Local Next builds passed for `apps/crm`, `apps/api`, `apps/admin` and `apps/website` using `npm run build -w <workspace>`. Admin logged cookie-dependent dynamic rendering for breaks, students and users. Middleware deprecation and workspace lockfile warnings remain.
- Local Chrome smoke checks used intercepted synthetic API responses. Covered 401, 403, 503, equal-size search replacement, empty results, missing and valid leads, blocked admissions, empty review, queue, callback and counselling views, and restricted sales controls.
- AI server and analyzer passed syntax checks. The repaired New leads query (limit 50, offset 0), count and detail projection with a nonexistent ID passed read-only against the configured Neon database. Live browser authentication, database writes, telephony, storage, model, email and payment integrations remain unverified. The browser smoke script was temporary. Preserve these scenarios in browser CI before release.
