# Skillyards Sales CRM — Production Readiness Audit

**Generated:** 2026-12-31  
**Scope:** `apps/crm` (Frontend) & `apps/api/src/app/api/crm` + `apps/api/src/modules/crm` (Backend & Neon PostgreSQL)

---

## 1. Executive Summary

Skillyards CRM ke **core lead & counselling workflows** live PostgreSQL (`neondb`) aur active API routes par chal rahe hain, lekin **10+ secondary/automation modules** abhi production ke liye ready nahi hain.

In adhure modules ke backend routes [`crmReleaseHold`](file:///d:/CRM-SKILLYARDS/Skillyards/apps/api/src/modules/crm/crm.permissions.js#L41-L45) policy par locked hain (jo har request par `{ authorized: false, reason: "CRM_RELEASE_HOLD" }` — HTTP `403` return karti hai), jiski wajah se frontend silently **hardcoded demo arrays**, **in-memory objects**, ya **browser `localStorage`** par fallback ho jata hai.

---

## 2. Production-Ready Modules (Active DB & APIs)

Yeh modules bina `crmReleaseHold` ke active (`canUseCrm` / `canAccessCrm`) hain aur direct Neon PostgreSQL se data read/write karte hain:

| Module | UI Route | Active API Endpoints | Status / Caveats |
| :--- | :--- | :--- | :--- |
| **Auth / Profile** | Navbar / Layout | `GET /api/crm/me` | Active; DB role grants (`crm_user_roles` / `users.role`) check karta hai |
| **Leads Directory & Detail** | `/leads`, `/leads/[id]` | `GET/POST /api/crm/leads`, `GET/PATCH /api/crm/leads/[id]`, `POST /api/crm/leads/bulk`, `POST /api/crm/leads/import` | Active (`enquiry_course` + `lead_status` enum Neon DB par synced); UI mein offline demo fallback code abhi cleanup karna baaki hai |
| **Call Queue & Distribution** | `/queue` | `GET /api/crm/queue`, `POST /api/crm/leads/[id]/claim`, `POST /api/crm/leads/[id]/auto-assign` | Active DB persistence |
| **Counselling Sessions** | `/counselling` | `GET/POST /api/crm/counselling`, `GET/PATCH /api/crm/counselling/[id]`, `reschedule`, `status`, `POST /api/crm/leads/[id]/counselling` | Active DB persistence; UI mein offline demo fallback code cleanup karna baaki hai |
| **Follow-up Agenda** | `/follow-ups` | `GET/POST /api/crm/follow-ups`, `PATCH/DELETE /api/crm/follow-ups/[id]` | Active DB persistence |
| **Duplicate Reviews** | `/duplicates` | `GET /api/crm/duplicates`, `POST /api/crm/duplicates/[id]/resolve` | Active DB persistence |
| **Batches, Staff & Teams** | `/batches` | `GET/POST /api/crm/batches`, `batches/[id]`, `GET /api/crm/staff`, `GET /api/crm/teams` | Active DB persistence |
| **Call Log Recording API** | `/leads/[id]` | `GET/POST /api/crm/leads/[id]/calls` | Endpoint active hai, lekin live telephony audio sync/player incomplete hai |
| **EOD Preview & Single Report Read** | `/eod` | `GET /api/crm/eod/preview`, `GET /api/crm/eod-reports/[id]` | Read/Preview active hai; Submit aur Amend locked hain |

---

## 3. Incomplete / Not Production-Ready Features

### A. Backend APIs Blocked by `crmReleaseHold` (HTTP 403) + Local Fallback

| # | Feature / Page | Blocked API Routes | Current Reality (Why Not Ready) | What Is Needed for Production |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **Admissions & Fees** (`/admissions`) | `GET/POST /api/crm/admissions` | UI (`admissions/page.jsx`) mein `DEMO_ENROLLMENTS` aur `localStorage` fallback chalta hai; Enroll modal DB par live persist nahi ho paata jab tak hold active hai. | Admissions ledger validation verify karein, `crmReleaseHold` ko `canAccessCrm` se replace karein, aur `DEMO_ENROLLMENTS` / `localStorage` fallback hatayein. |
| 2 | **Executive Analytics** (`/analytics`) | `GET /api/crm/analytics` | UI (`analytics/page.jsx`) `FALLBACK_DATA` dikhata hai; live funnel/leaderboard stats API hold ke kaaran block hote hain. | Analytics SQL aggregations verify karein, `canAccessCrm` enable karein, aur `FALLBACK_DATA` hatayein. |
| 3 | **Auto Lead Routing & SLA Engine** (`/routing`) | `GET/POST /api/crm/routing` | Routing rules, rep capacity caps, routing logs, aur SLA timers sirf browser `localStorage` (`leadRoutingEngine.js`) + `SEEDED_UNATTENDED_DEMO` mein chal rahe hain. | Routing rules ke liye DB persistence + server-side background SLA escalation worker/cron implement karein, aur `crmReleaseHold` hatayein. |
| 4 | **Omnichannel Inbox & Outreach** (`/inbox`) | `GET/POST /api/crm/inbox`, `inbox/[id]`, `POST /api/crm/leads/[id]/outreach` | `inbox/[id]/route.js` mein in-memory `THREAD_MESSAGES` hai; UI `INITIAL_THREADS`, `INITIAL_MESSAGES_MAP` aur `localStorage` use karta hai. Real WhatsApp / SMS two-way delivery integrated nahi hai. | WhatsApp Business Cloud API / SMS / Email provider integrate karein, incoming webhook + DB `messages` table persist karein, aur `crmReleaseHold` hatayein. |
| 5 | **Drip Cadences / Workflows** (`/cadences`) | `GET/POST /api/crm/cadences`, `cadences/[id]`, `cadences/[id]/enroll` | API mein in-memory/demo fallback hai; UI mein `BASE_DEMO_CADENCES` aur `localStorage` chalta hai. Koi automated scheduler nahi hai jo Day 1/3/7 steps bheje. | Cadence definitions & enrollment states ko DB tables mein store karein, background job runner lagayein, aur `crmReleaseHold` hatayein. |
| 6 | **Marketing Campaigns** (`/campaigns`) | `GET/POST /api/crm/campaigns`, `campaigns/[id]` | API blocked hai; UI `localStorage` aur seeded demo data par kaam karta hai. | Campaign CRUD + UTM attribution persistence verify karke `canAccessCrm` enable karein. |
| 7 | **Academic Cohorts** (`/cohorts`) | `GET/POST /api/crm/cohorts`, `cohorts/[id]`, `cohorts/reserve`, `cohorts/transfer` | API mein fallback/demo behavior hai; UI `BASE_DEMO_COHORTS` aur `localStorage` use karta hai. | Seat reservation & student transfer transactions ko DB par verify karein aur `crmReleaseHold` hatayein. |
| 8 | **Sales Incentives** (`/incentives`) | `GET/POST /api/crm/incentives`, `GET/PUT /api/crm/incentives/slabs` | UI `INITIAL_REPS` aur `localStorage` par payouts approve/store karta hai; backend hold par hai. | Payout calculation & slab rules DB par audit karke `canAccessCrm` enable karein. |
| 9 | **EOD Report Submit & Amend** (`/eod`) | `POST /api/crm/eod-reports`, `POST /api/crm/eod-reports/[id]/amend` | Preview GET active hai, lekin report submit/amend routes `crmReleaseHold` par hain; UI mein `FALLBACK_EOD_REPORTS` hai. | EOD submission & amendment persistence verify karke hold remove karein. |
| 10 | **CRM AI Copilot Chatbot** (Floating Widget) | `POST /api/crm/chatbot` | API route `crmReleaseHold` par locked hai, **aur** `apps/api/.env` mein `GEMINI_API_KEY` set nahi hai. Chatbot client-side rule-based `chatbotEngine.js` par chal raha hai. | `apps/api/.env` mein valid `GEMINI_API_KEY` add karein aur `chatbot/route.js` par `canUseCrm` enable karein. |

---

### B. Frontend, Integrations & Environment Gaps

1. **Notification & SLA Alert Center (`apps/crm/src/lib/alertsEngine.js`):**
   - Read/dismiss state aur alert triggers browser `localStorage` (`READ_ALERTS`, `DISMISSED_ALERTS`, custom local leads/sessions/follow-ups) par depend karte hain. Cross-device real-time alerts ke liye DB-backed notifications API chahiye.
2. **Call Recording Player (`apps/crm/src/components/leads/CallRecordingAudioPlayer.jsx`):**
   - Abhi simulated audio timer/waveform bars implement kiye gaye hain; real telephony audio URLs/R2 storage streaming pipeline connect karni hogi.
3. **Silent Demo Fallbacks on Active Pages:**
   - `leads/page.jsx` aur `counselling/page.jsx` (jinke backend endpoints active hain) mein bhi error/offline hone par demo fallback dikhane ka code abhi maujood hai. Production mein silent demo rows dikhane ke bajaye clear error banner + retry dikhana chahiye.
4. **Missing `apps/crm/.env`:**
   - `apps/crm` directory mein `.env` file nahi hai. Production deploy ke time API URL environment variable aur `apps/api/.env` mein production `ALLOWED_ORIGINS` configure karna zaroori hai.
5. **Leftover Payment / Installment / Razorpay Endpoints (`apps/api`):**
   - Payment/EMI aur calling features CRM UI se hata diye gaye hain, lekin backend mein yeh routes abhi bhi maujood hain:
     - `apps/api/src/app/api/crm/installments/route.js` (`collect`, `remind`)
     - `apps/api/src/app/api/crm/payments/route.js` (`generate-link`, `simulate-webhook`)
     - `apps/api/src/app/api/crm/webhooks/razorpay/route.js` (yeh `ACTIVE` policy par hai jabki baaki `crmReleaseHold` par hain)
   - Production se pehle unused routes ko remove ya explicitly disable karna chahiye.

---

## 4. Environment Configuration Status (`apps/api/.env`)

- **Configured Keys:** `DATABASE_URL` (Neon DB), `JWT_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_EMAIL`, `R2_ACCESS_KEY`, `R2_SECRET_KEY`, `R2_BUCKET`, `R2_ENDPOINT`, `CALL_TRACKER_SECRET`, `RECAPTCHA_SECRET_KEY`, `PDF_SERVICE_URL`, `PDF_SERVICE_API_KEY`, `PDFSHIFT_API_KEY`, `ALLOWED_ORIGINS`.
- **Missing Keys for Blocked/Incomplete CRM Features:**
  - `GEMINI_API_KEY` (required for `/api/crm/chatbot` AI responses)
  - WhatsApp Business Cloud API credentials (if enabling live 2-way `/inbox` & `/cadences` WhatsApp automation)
  - `apps/crm/.env` (for production API origin config)

---

## 5. Production Go-Live Priority Checklist

1. **P0 — Security & Cleanup:**
   - Unused `payments/*`, `installments/*`, aur `webhooks/razorpay` routes ko audit/remove karein.
   - `leads/page.jsx` aur `counselling/page.jsx` se silent demo fallbacks hatakar real error states rakhein.
   - `apps/crm/.env` aur production `ALLOWED_ORIGINS` set karein.
2. **P1 — Core Operations Unlock (`crmReleaseHold` -> `canAccessCrm` / `canUseCrm`):**
   - **Analytics** (`/api/crm/analytics`), **Admissions** (`/api/crm/admissions`), **EOD Submit/Amend** (`/api/crm/eod-reports`), aur **Campaigns** (`/api/crm/campaigns`) ke DB queries audit karke unhold karein aur UI se `localStorage`/demo data hatayein.
   - **Chatbot** (`/api/crm/chatbot`) ke liye `GEMINI_API_KEY` add karein aur `canUseCrm` lagayein.
3. **P2 — Automation & External Integrations:**
   - **Lead Routing & SLA** (`/routing`) ke liye DB persistence + server-side SLA escalation cron worker banayein.
   - **Omnichannel Inbox & Drip Cadences** (`/inbox`, `/cadences`) ke liye WhatsApp/Email/SMS providers aur background scheduler implement karein.
   - **Notifications (`alertsEngine.js`)** ko `localStorage` se hata kar `notifications` DB table se sync karein.
   - **Cohorts** & **Incentives** ko unhold karke `localStorage` fallbacks remove karein.
