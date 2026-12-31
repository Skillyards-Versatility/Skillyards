# Skillyards Field Sales Tracking — System Architecture Audit & Implementation Blueprint

> **Status:** Read-Only Architecture Discovery (No code, schemas, migrations, or env files modified)
> **Date:** December 31, 2026
> **Target System:** Skillyards Monorepo (`apps/api`, `apps/admin`, `packages/db`, + proposed Android Field Sales App)

---

## 1. Executive Summary

The Skillyards monorepo is an **npm workspaces** (`apps/*`, `packages/*`) platform built around **Next.js 16** (for `website`, `admin`, and `api`), **Drizzle ORM** on **Neon Serverless PostgreSQL** (`packages/db`), **Cloudflare R2**, **Upstash Redis / QStash**, and two Express microservices (`ai-service`, `pdf-service`), deployed via GitHub Actions + PM2 on a single VPS (`/var/www/skillyards`).

**Key Discovery Findings:**
1. **`OUTSIDE_SALES` role already exists** in `packages/db/src/schema/users.js`, `apps/api/src/lib/permissions.js`, and `apps/admin/src/components/layout/Sidebar.jsx` — however, **no field-sales, GPS, institution, or B2B visit tables exist yet**.
2. **Mobile Auth Gap (Critical):** Login currently exists *only* as a Next.js Server Action in `apps/admin/src/actions/auth.js` setting an `httpOnly` `session` cookie. `apps/api/src/lib/auth.js` **only reads cookies** (`req.cookies.get("session")`) and ignores `Authorization: Bearer` headers, and `apps/api` has **no `/api/auth/login`, `/refresh`, `/logout`, or `/me` endpoints**.
3. **Real-Time Gap (Critical):** **Socket.IO is NOT installed anywhere** in the monorepo. Upstash Redis is used **only** for rate limiting (`apps/api/src/lib/rateLimiter.js`). Existing chat "real-time" (`conversations/[id]/events`) is **3-second DB-polling SSE** inside Next.js Route Handlers.
4. **Mobile Feasibility:** Proposed **React Native + Expo + TypeScript + `expo-location` + `expo-sqlite`** is viable, **but requires Expo Development Builds (Prebuild / EAS)** — Expo Go cannot run reliable Android foreground location services.
5. **Scalability & Cost:** Single-VPS + Neon can comfortably handle **20–100 field employees** *if* GPS points are **batched** on-device (e.g., capture every 30s, upload batch every 2–5 min) and **live state** is cached in Redis instead of writing/polling Postgres every 30s per device. At **500 employees** without batching, raw 30s writes (~16.7 writes/sec sustained, ~14.4M rows/month) will saturate Neon WebSocket connections and inflate DB storage/compute costs.

---

## 2. Existing Monorepo Architecture

- **Package Manager:** `npm` (`package-lock.json`, `lockfileVersion: 3`; `apps/website/package-lock.json` also exists).
- **Workspace Config:** `/home/chakresh/Skillyards/package.json` → `"workspaces": ["apps/*", "packages/*"]`.
- **Turborepo:** `turbo.json` **NOT FOUND** in repository. Root uses `concurrently` (`^9.2.1`) and `npm -w <workspace>`.
  - *Note:* Root `package.json` `dev` script still references `apps/erp`, which does not exist in `apps/`. `apps/crm/` contains only stale `.next/` and `node_modules/` (no `package.json` or `src/`). `apps/docs/` contains only documentation (`FAQ_SEO_CHANGES.md`).

### Applications & Packages Inventory

| App / Package | Path | Tech Stack | Port (Dev) | Responsibility |
| :--- | :--- | :--- | :--- | :--- |
| **`apps/website`** | `apps/website/package.json` | Next.js `^16.1.6`, React `19.2.0`, Tailwind v4, Sanity Client | `3001` | Public marketing site, SEO pages, blog, 10-min test, careers; proxies forms/test to `apps/api`. |
| **`apps/admin`** | `apps/admin/package.json` | Next.js `16.2.3` (`reactCompiler: true`), React `19.2.4`, Tailwind v4, shadcn/ui, Recharts | `3002` | Internal ERP/Admin panel: students, fees, enquiries, EOD, breaks, leaves, calls, chat, careers, users. |
| **`apps/api`** | `apps/api/package.json` | Next.js `16.1.6` (Route Handlers + `src/proxy.js`), `@upstash/redis`, `@upstash/qstash`, `jose`, `resend`, R2 S3 | `3000` | Core REST/SSE backend API, JWT verification, rate limiting, R2 file streaming, cron, PDF/AI orchestration. |
| **`apps/cms`** | `apps/cms/package.json` | Sanity Studio `^5.25.1`, Vite, React `^19.2.4` | — | Headless CMS (`projectId: 2it7abok`, `dataset: production`); builds static bundle to `apps/cms/dist/`. |
| **`apps/ai-service`** | `apps/ai-service/package.json` | Express `^4.19.2`, `@google/genai` `^2.9.0`, `@repo/db`, R2 S3 | `3005` | In-memory queue (`POST /api/audit`) analyzing call recordings from R2 via Gemini 2.5 Flash. |
| **`apps/pdf-service`** | `apps/pdf-service/package.json` | Express `^4.18.2`, Puppeteer `^22.0.0`, R2 S3 | `3001` (overrideable via `PORT`) | Headless Chrome PDF generator (`POST /generate`, `x-internal-key`), callbacks to `apps/api`. |
| **`packages/db`** | `packages/db/package.json` | `@neondatabase/serverless` `^0.10.0`, `drizzle-orm` `^0.36.0` (root `^0.45.1`), `ws` | — | Shared Drizzle ORM schemas (`23` active files) & Neon WebSocket `Pool` client (`@repo/db`). |

```mermaid
flowchart LR
  Web["apps/website (Next 16 :3001)"] -->|HTTP Proxy / REST| API["apps/api (Next 16 :3000)"]
  Admin["apps/admin (Next 16 :3002)"] -->|Server Actions / Rewrite /api/*| API
  Admin -->|Direct Drizzle Queries| DB[("Neon Postgres (@repo/db)")]
  API -->|Drizzle WebSocket Pool| DB
  API -->|Rate Limits| Redis[("Upstash Redis (REST)")]
  API -->|R2 S3 SDK| R2[("Cloudflare R2")]
  API -->|HTTP POST| AI["apps/ai-service (Express :3005)"]
  API -->|HTTP POST / PDFShift| PDF["apps/pdf-service (Express)"]
  Admin -->|Delayed Webhooks| QStash["Upstash QStash"] -->|POST /api/breaks/check-limit| API
  GH["GitHub Actions Cron"] -->|POST /api/cron/eod| API
```

---

## 3. Admin Panel Analysis (`apps/admin`)

- **Framework & Language:** Next.js `16.2.3` (App Router), React `19.2.4`, **JavaScript** (`jsconfig.json` with `@/* -> ./src/*`, `@repo/db -> ../../packages/db/src`; no `tsconfig.json`).
- **Styling & UI:** Tailwind CSS v4 (`src/app/globals.css`), `shadcn/ui` (`components.json`: `style: "radix-nova"`, `tsx: false`), `radix-ui` `^1.4.3`, `lucide-react` `^1.8.0`, `sonner` toasts, `recharts` `^3.10.0`, `next-themes`.
- **Layout & Navigation (`src/app/(authenticated)/layout.js`, `src/components/layout/Sidebar.jsx`):**
  - Authenticated layout fetches `getSession()`, queries `users` directly via `@repo/db`, and loads `settings` feature flags.
  - `Sidebar.jsx` defines `ROLE_LEVEL`: `SALES: 0, HR: 0, DEVELOPER: 0, DIGITAL_MARKETER: 0, EDITOR: 0, OUTSIDE_SALES: 0, MANAGER: 1, ADMIN: 2`.
  - Nav items filter by `minRole`, `roles` array (e.g., `Careers: ["ADMIN", "MANAGER", "HR"]`), and `featureFlag` (`settings`).
- **API Integration Pattern (Hybrid):**
  - `next.config.mjs` rewrites `/api/:path*` to `INTERNAL_API_URL || NEXT_PUBLIC_API_URL || "http://localhost:3000"`.
  - Server Actions (`src/actions/eod.js`, `leaves.js`, `career.js`, `status.js`) call `apps/api` forwarding `Cookie: session=<token>` via `getAuthHeaders()` (`src/lib/auth.js`).
  - **Anti-pattern to note:** Several modules (`actions/auth.js`, `actions/users.js`, `actions/breaks.js`, `actions/calls.js`, `app/api/enquiries/*`) bypass `apps/api` and query `@repo/db` directly.
- **Existing Staff / Attendance / Sales Modules:**
  - **Users (`(authenticated)/users`):** Already supports `OUTSIDE_SALES` role and `outside_sales` team in `UserManagementClient.jsx`.
  - **EOD (`(authenticated)/eod`):** Accepts `outside_sales` in `VALID_TEAMS` (`apps/api/src/app/api/eod/route.js`), enforces 11:59 PM IST cutoff & no Sundays.
  - **Breaks (`(authenticated)/breaks`):** CRUD lives directly in `apps/admin/src/actions/breaks.js` against `@repo/db` + Upstash QStash webhooks to `apps/api/src/app/api/breaks/check-limit/route.js`.
  - **Leaves (`(authenticated)/leaves`):** Proxies to `apps/api/src/app/api/leaves/**`.
  - **Field Operations Integration Point:** Add a new route group `/field-sales` (or `/field-ops`) under `apps/admin/src/app/(authenticated)/`, gated to `minRole: "MANAGER"` (and optionally `featureFlag: "field_sales_feature"` in `settings`), plus a `"Field Operations"` entry in `Sidebar.jsx` with `MapPin` icon.

---

## 4. Authentication & Authorization Audit

### Current Flow
1. **Login (`apps/admin/src/actions/auth.js:15-82`):** Server Action validates email/password with `zod`, queries `users` via `@repo/db`, verifies `bcryptjs` hash, signs an `HS256` JWT (`{ userId, name, role, expires }`, `7d` expiry) with `JWT_SECRET` using `jose`, and sets an `httpOnly`, `sameSite: "lax"` cookie named `session` (`domain: ".skillyards.in"` in prod).
2. **API Verification (`apps/api/src/lib/auth.js:78-81`):** `getRequestContext(req)` **only reads `req.cookies?.get?.("session")?.value`**. It does **NOT** read `Authorization: Bearer <token>`.
3. **RBAC (`apps/api/src/lib/permissions.js`):** Defines `ROLES` (`ADMIN`, `MANAGER`, `SALES`, `HR`, `DEVELOPER`, `DIGITAL_MARKETER`, `EDITOR`, `OUTSIDE_SALES`, `STUDENT`) and policy functions (`canAccessStudent`, `canAccessEnquiry`, `canAccessReceipt`, etc.).
4. **Missing Mobile Auth Endpoints:** `apps/api/src/app/api/auth/` only contains `send-reset-email/route.js`. There is **no** `/api/auth/login`, `/api/auth/refresh`, `/api/auth/logout`, or `/api/auth/me`.

### Can a React Native App Authenticate Today?
**No — not securely without modifications.** Browser `httpOnly` cookies are fragile across React Native `fetch` / background services (e.g., `expo-task-manager` headless JS tasks on Android do not reliably share WebView/fetch cookie jars), and `apps/api` lacks login/refresh/Bearer support.

### Required Modifications for Mobile Auth
1. **Bearer Token Support in `apps/api/src/lib/auth.js`:** Update `getRequestContext(req)` to check `req.headers.get("authorization")` (`Bearer <token>`) in addition to the `session` cookie. (`apps/api/src/utils/cors.js:18` already allows `Authorization` header.)
2. **New Auth Endpoints in `apps/api/src/app/api/auth/`:**
   - `POST /api/auth/login` — Rate-limited, verifies `bcryptjs` password, optionally checks `role` / `deviceId`, returns `{ accessToken, refreshToken, user }`.
   - `POST /api/auth/refresh` — Validates rotated opaque refresh token (stored hashed in a new `refresh_tokens` table) and issues new short-lived access JWT (e.g., `15m–1h`).
   - `POST /api/auth/logout` — Revokes refresh token in DB.
   - `GET /api/auth/me` — Hydrates fresh user profile/role/team (`OUTSIDE_SALES`).
3. **Mobile Token Storage:** Store `accessToken` and `refreshToken` in **`expo-secure-store`** (Android Keystore-backed), never `AsyncStorage`.

---

## 5. Backend API Analysis (`apps/api`)

- **Framework:** Next.js `16.1.6` App Router Route Handlers (`74` route files under `apps/api/src/app/api/`), React `19.2.3`.
- **Middleware & Routing (`apps/api/src/lib/middleware.js`, `src/proxy.js`):**
  - `70/74` routes wrap handlers with `createProtectedRoute(handler, { policy, resourceLoader, isPublic, internalServiceOnly, rateLimit })`.
  - `src/proxy.js` handles CORS `OPTIONS` preflight and injects `corsHeaders(request)`.
  - **Bug noted:** `apps/api/src/utils/cors.js` lists `GET, POST, PUT, DELETE, OPTIONS` in `Access-Control-Allow-Methods` — **`PATCH` is missing** even though multiple routes export `PATCH`.
  - **Security observations:** `apps/api/src/app/api/telephony/audit/route.js` is `isPublic: true` with unconditional `authorized: true`; `apps/api/src/app/api/notifications/subscribe/route.js` omits `policy` in `createProtectedRoute` (will throw `TypeError` -> `500`); `apps/api/src/app/api/breaks/check-limit/route.js` lacks Upstash QStash signature verification.
- **Validation & Responses:**
  - Domain modules live in `apps/api/src/modules/<domain>/*.schema.js` using `zod`.
  - `apps/api/src/utils/response.js` exports `success(data, message)` / `error(message, data)`, but is only used in 3 routes; most routes return `Response.json(...)` directly.
- **Rate Limiting (`apps/api/src/lib/rateLimiter.js`):** Upstash Redis REST atomic Lua fixed-window (`burst`, `hourly`, `daily`, `global`) with in-memory `Map` fallback and fail-open behavior.
- **Logging:** Structured `console.log`/`error` with `[requestId]`, `latencyMs`, and ISO timestamp via `getRequestContext`.
- **Proposed Namespace Evaluation (`/api/v1/tracking/`):**
  - All 74 existing routes use `/api/<domain>/...` **without** `/v1/`. Introducing `/api/v1/tracking/` breaks consistency unless you plan to version all new mobile APIs.
  - **Recommendation:** Use `/api/tracking/...` (matching `/api/careers`, `/api/eod`, `/api/telephony`) **or** `/api/v1/tracking/...` only if explicitly versioning mobile contracts to protect older Android APKs from breaking changes (justifiable for mobile!).

---

## 6. Database Analysis (`packages/db`)

- **Provider & Driver:** Neon Serverless PostgreSQL via `@neondatabase/serverless` WebSocket `Pool` (`packages/db/src/client.js`) + `drizzle-orm` (`^0.36.0` in `packages/db`, `^0.45.1` at root).
- **Primary Keys & Timestamps:**
  - Standard: `uuid("id").defaultRandom().primaryKey()` (only `employees.js` omits `defaultRandom()`, `settings.js` uses `text` PK).
  - Timestamps: `timestamp("...")` (without timezone) `.defaultNow().notNull()` on newer tables (`enquiries.js` uses `withTimezone: true`). IST dates stored as `text("date")` (`"YYYY-MM-DD"`) or SQL `date`.
  - Roles/Statuses: Plain `text` columns (no `pgEnum`).
- **Migrations (`packages/db/migrations/`):** 29 SQL files + `_journal.json`, but **mixed workflow**: manual SQL files (`0022`, `0023`, `0025`), duplicate prefixes (`0021_*`, `0025_*`), journal mismatch at `0020`, ad-hoc `run-migration-*.js` scripts, and `job.js` pushed via `drizzle-kit push` without a generated SQL file.
- **Existing Relevant Tables:**
  - `users` (`users.js`): `id`, `name`, `email`, `role` (`OUTSIDE_SALES`), `team` (`outside_sales`), `phone`, `lastSeenAt`.
  - `eod_reports` (`eodReports.js`), `breaks` (`breaks.js`), `leaves` (`leaves.js`), `follow_ups` (`followUps.js`), `counselling_sessions` (`counsellingSessions.js`).
  - **Institution / B2B Tables:** **None exist** anywhere in `packages/db`.
- **PostGIS Evaluation:**
  - **Not needed for v1.** Storing `doublePrecision` `latitude` and `longitude` with B-tree indexes on `(session_id, recorded_at)` and `(user_id, recorded_at)` handles all route playback, last-known location, and check-in geofence checks (via SQL/JS Haversine formula). PostGIS is only worthwhile if you later add complex polygon territory containment queries (`ST_Contains`). *(Whether PostGIS extension is enabled on the current Neon plan is `NOT VERIFIED`.)*

---

## 7. Redis & Real-Time Infrastructure

- **Redis Provider & Client:** `@upstash/redis` `^1.38.2` (HTTP REST client in `apps/api/src/lib/rateLimiter.js`), used **solely for rate limiting**. No `ioredis`, no caching layer, no Redis Pub/Sub.
- **Socket.IO Availability:** **Does NOT exist** anywhere in the monorepo.
- **Existing Real-Time (`apps/api/src/app/api/conversations/[id]/events/route.js` & `channels/[id]/events/route.js`):**
  - Implemented as **DB-polling SSE** (`ReadableStream` + `setInterval(..., 3000)` querying Postgres every 3 seconds).
  - `apps/admin/src/components/chat/ChatThreadClient.jsx` connects via `EventSource` with exponential backoff (`1s–30s`).
  - Typing state (`typing.store.js`) is process-local `Map` (breaks across multiple instances).

### Evaluation of Proposed Real-Time Architecture
Proposed: `Mobile App → API → PostgreSQL + Redis → Socket.IO → Admin Panel`

- **Critical Infrastructure Constraint:** `apps/api` is a **Next.js App Router** application. You **cannot cleanly attach a stateful Socket.IO server** inside Next.js App Router Route Handlers (especially behind PM2 cluster mode or serverless timeouts).
- **Two Viable Options on Current Infrastructure:**
  1. **Recommended (Zero New Process, Uses Existing Stack):**
     - `Mobile App` → `POST /api/tracking/locations/batch` (`apps/api`) → **Batch insert** into `employee_location_history` (Postgres) + **HSET/SET** latest coordinates per employee in **Upstash Redis** (`tracking:live:<userId>`, TTL 15 min).
     - `Admin Panel Live Map` → Polls `GET /api/tracking/admin/live` every `10–15s` **OR** connects to a lightweight SSE stream `/api/tracking/admin/events` that **reads ONLY Upstash Redis** (`HGETALL tracking:live` — zero Postgres load!).
  2. **If Sub-Second Socket.IO Push Is Strictly Required:**
     - Run a **dedicated Node/Express + Socket.IO microservice** (similar to `apps/ai-service` on its own port, e.g. `:3006`, behind Nginx `Upgrade: websocket` proxy) with Redis Pub/Sub (`ioredis` if TCP Redis is used, or polling/HTTP webhook from `apps/api`). Overkill for 30s GPS intervals.

---

## 8. Existing Infrastructure & Deployment

- **Deployment Workflow (`.github/workflows/deploy-vps.yml`):**
  - Deploys via SSH (`appleboy/ssh-action@v1`) to `/var/www/skillyards` with `PM2_HOME="/root/.pm2"`.
  - PM2 process names confirmed: `skillyards-api`, `skillyards-admin`, `skillyards-website`, `skillyards-pdf`, `skillyards-ai`. (`apps/cms` builds statically to `apps/cms/dist/`.)
  - Scheduled EOD Cron (`.github/workflows/eod-cron.yml`): Mon–Sat `18:29 UTC` (`23:59 IST`).
- **Missing from Repository (`NOT VERIFIED`):**
  - `ecosystem.config.cjs` (PM2 ports, cluster instances, memory limits) — `NOT VERIFIED`
  - Nginx virtual host configs (`proxy_pass`, timeouts, WebSocket headers, static `apps/cms/dist`) — `NOT VERIFIED`
  - VPS CPU / RAM / Disk specs, OS version, Node.js version, SSL/TLS Certbot vs Cloudflare mode — `NOT VERIFIED`
- **Production Domain Pattern (from `apps/website/next.config.mjs` & `apps/api/src/utils/cors.js`):**
  - `www.skillyards.in` (website), `admin.skillyards.in` (admin), `api.skillyards.in` (API), `cms.skillyards.in` (CMS).

### Capacity Check (30s GPS Interval, 8 hrs/day, 30 days/month)
- **Raw Math per Employee:** `960` points/day (`28,800` points/month).
- **20–50 Employees:** `0.67–1.67` raw writes/sec (`576k–1.44M` rows/mo). **Easily supported** by current single VPS + Neon **with batching**.
- **100 Employees:** `3.33` raw writes/sec (`2.88M` rows/mo). Supported **only if** batched (e.g., 10 points/request every 5 min = `0.33` HTTP req/sec instead of `3.33` req/sec) and live map reads from Redis, not Postgres.
- **500 Employees:** `16.7` raw writes/sec (`14.4M` rows/mo). **Will bottleneck** single-VPS Next.js API + Neon WebSocket pool if unbatched. Requires mobile batching (2–5 min), `90-day` location history retention/archival (e.g. R2 Parquet/JSON cold archive), and likely VPS/Neon tier upgrades.

---

## 9. Mobile Application Feasibility (Android)

Proposed Stack: **React Native + Expo + TypeScript + `expo-location` + `expo-sqlite` + Android Foreground Service**.

- **Compatibility:** Fully compatible with the existing Node/React ecosystem (`apps/mobile` can live inside `apps/*` or as a standalone repo; note React `19.x` in web apps vs React Native's pinned React version — keep `apps/mobile` isolated from root `react` hoisting if placed in the monorepo using `nohoist` or separate lockfile).
- **Expo Managed (Expo Go) vs Development Build:**
  - **Expo Development Build (`npx expo prebuild` / EAS Build) is REQUIRED.** Expo Go does **not** reliably support custom Android foreground service permissions (`FOREGROUND_SERVICE_LOCATION`), persistent background task execution, or battery-optimization exemption prompts.
- **Android OS Constraints (13 / 14 / 15):**
  - **Android 13 (API 33+):** Runtime `POST_NOTIFICATIONS` permission required before showing the mandatory persistent foreground service notification.
  - **Android 14 (API 34+):** Must declare `foregroundServiceType="location"` in `AndroidManifest.xml` + request `FOREGROUND_SERVICE_LOCATION`; foreground service must be started while app is in foreground (on "Start Field Duty" tap).
  - **Android 15 (API 35+):** Stricter limits on starting foreground services from `BOOT_COMPLETED` or background receivers — employee must explicitly tap "Start Duty" in-app; `expo-location` + `expo-task-manager` handles the foreground service when started from UI.
  - **Background Location Permission:** Android 11+ requires two-step grant (`ACCESS_FINE_LOCATION` "While using the app" first, then `ACCESS_BACKGROUND_LOCATION` "Allow all the time" via Settings).
- **OEM Battery Killers (Critical Reality):**
  - Chinese OEMs (Vivo, Oppo, Xiaomi/Redmi, Realme, OnePlus) aggressively kill background tasks even with a foreground service. App **must** check `PowerManager.isIgnoringBatteryOptimizations` and guide the user to disable battery optimization (note: `OnboardingActivity` in the existing call-tracker Android app already does this!).
- **Offline Sync Architecture:**
  - `expo-task-manager` background callback writes GPS points (`lat, lng, accuracy, speed, battery, recorded_at, synced=0`) into **`expo-sqlite`**.
  - Every `2–5 minutes` (or when `>= 10` unsynced points and network is online), upload `POST /api/tracking/locations/batch` (`max 100` points/req) and mark `synced = 1` (prune synced rows > 24h old).

---

## 10. Proposed Field Sales Architecture

```mermaid
flowchart TB
  subgraph Mobile["Android App (Expo Dev Build + TS)"]
    UI["Duty / Visits / Leads UI"]
    FG["expo-location + TaskManager (30s GPS)"]
    SQLite[("expo-sqlite (Offline Queue)")]
    Sec["expo-secure-store (Access + Refresh JWT)"]
    FG --> SQLite
    UI --> SQLite
  end

  subgraph Backend["apps/api (Next.js 16)"]
    Auth["/api/auth/* (Bearer + Refresh)"]
    TrackAPI["/api/v1/tracking/* (Batch GPS, Duty, Visits)"]
    AdminAPI["/api/v1/tracking/admin/* (Live Map, Routes, Reports)"]
  end

  subgraph Data["Data & Cache"]
    PG[("Neon Postgres (@repo/db)")]
    Redis[("Upstash Redis (Live Locations + Rate Limits)")]
  end

  subgraph Admin["apps/admin (Next.js 16)"]
    MapUI["Field Ops Dashboard & Live Map (10-15s Poll / Redis SSE)"]
  end

  Mobile -->|HTTPS Bearer JWT| Auth
  SQLite -->|Batch Upload every 2-5m| TrackAPI
  TrackAPI -->|Batch INSERT| PG
  TrackAPI -->|SET tracking:live:userId| Redis
  Admin -->|Cookie / SSE| AdminAPI
  AdminAPI -->|Live Coords| Redis
  AdminAPI -->|History / Visits / Reports| PG
```

---

## 11. Database Schema Recommendation (`packages/db`)

Follow existing conventions: `uuid("id").defaultRandom().primaryKey()`, `timestamp(...)`, `text` statuses, explicit `index()` on query keys. *(Do NOT create yet.)*

1. **`institutions`** (Master B2B schools/colleges/coaching centers)
   - `id` (uuid PK), `name` (text, notNull), `type` (`SCHOOL | COLLEGE | COACHING | OTHER`), `address` (text), `city` (text), `latitude` (doublePrecision), `longitude` (doublePrecision), `contactName` (text), `contactPhone` (text), `assignedTo` (uuid FK -> `users.id` onDelete `set null`), `leadStatus` (`NEW | CONTACTED | INTERESTED | FOLLOW_UP | CONVERTED | NOT_INTERESTED`), `isActive` (boolean), `createdAt`, `updatedAt`.
   - Indexes: `(assignedTo, leadStatus)`, `(city)`.
2. **`employee_tracking_sessions`** (Daily duty shifts / attendance)
   - `id` (uuid PK), `userId` (uuid FK -> `users.id` onDelete `cascade`, notNull), `deviceId` (uuid FK -> `employee_tracking_devices.id` onDelete `set null`), `date` (text `"YYYY-MM-DD"` IST, notNull), `startedAt` (timestamp, notNull), `endedAt` (timestamp), `startLat` (doublePrecision), `startLng` (doublePrecision), `endLat` (doublePrecision), `endLng` (doublePrecision), `totalDistanceMeters` (integer default 0), `status` (`ACTIVE | COMPLETED | AUTO_CLOSED`), `createdAt`.
   - Indexes: `(userId, date)`, `(status)`.
3. **`employee_location_history`** (High-volume GPS breadcrumbs)
   - `id` (uuid PK), `sessionId` (uuid FK -> `employee_tracking_sessions.id` onDelete `cascade`, notNull), `userId` (uuid FK -> `users.id` onDelete `cascade`, notNull), `latitude` (doublePrecision, notNull), `longitude` (doublePrecision, notNull), `accuracy` (real), `speed` (real), `heading` (real), `batteryLevel` (integer), `isMocked` (boolean default false), `recordedAt` (timestamp, notNull), `receivedAt` (timestamp defaultNow).
   - Indexes: `(sessionId, recordedAt)`, `(userId, recordedAt)`.
4. **`employee_visits`** (Institution check-in / check-out + meeting notes)
   - `id` (uuid PK), `sessionId` (uuid FK -> `employee_tracking_sessions.id` onDelete `cascade`, notNull), `userId` (uuid FK -> `users.id` onDelete `cascade`, notNull), `institutionId` (uuid FK -> `institutions.id` onDelete `cascade`, notNull), `checkInAt` (timestamp, notNull), `checkInLat` (doublePrecision), `checkInLng` (doublePrecision), `checkOutAt` (timestamp), `checkOutLat` (doublePrecision), `checkOutLng` (doublePrecision), `leadStatusAfter` (text), `meetingNotes` (text), `contactPersonMet` (text), `nextFollowUpDate` (date), `createdAt`, `updatedAt`.
   - Indexes: `(userId, checkInAt)`, `(institutionId, checkInAt)`, `(sessionId)`.
5. **`employee_tracking_devices`** (Device & permission telemetry)
   - `id` (uuid PK), `userId` (uuid FK -> `users.id` onDelete `cascade`, notNull), `deviceUuid` (text, notNull), `platform` (`android | ios`), `model` (text), `osVersion` (text), `appVersion` (text), `pushToken` (text), `batteryOptimized` (boolean), `lastSyncAt` (timestamp), `createdAt`, `updatedAt`.
   - Unique index: `(userId, deviceUuid)`.
6. **`refresh_tokens`** (Mobile JWT rotation & revocation)
   - `id` (uuid PK), `userId` (uuid FK -> `users.id` onDelete `cascade`, notNull), `tokenHash` (text, unique, notNull), `deviceUuid` (text), `expiresAt` (timestamp, notNull), `revokedAt` (timestamp), `createdAt`.

---

## 12. API Endpoint Recommendation (`apps/api`)

Use `/api/v1/tracking/*` (explicit versioning protects older mobile APKs) + `/api/auth/*`:

- **Mobile Auth (`/api/auth/*`):**
  - `POST /api/auth/login` (public, rate-limited)
  - `POST /api/auth/refresh` (public, rate-limited)
  - `POST /api/auth/logout` (protected, Bearer/cookie)
  - `GET /api/auth/me` (protected, Bearer/cookie)
- **Field Employee Endpoints (`/api/v1/tracking/*` — role `OUTSIDE_SALES`, `SALES`, `MANAGER`, `ADMIN`):**
  - `POST /api/v1/tracking/devices/register` — Register device/OS/app version & push token.
  - `POST /api/v1/tracking/sessions/start` — Start field duty (`startLat`, `startLng`).
  - `POST /api/v1/tracking/sessions/end` — End field duty (`endLat`, `endLng`, compute distance).
  - `GET /api/v1/tracking/sessions/current` — Resume active duty state after app restart.
  - `POST /api/v1/tracking/locations/batch` — Upload up to `100` offline/live GPS points; bulk-insert to Postgres + update latest point in Upstash Redis (`tracking:live:<userId>`).
  - `GET /api/v1/tracking/institutions` — Assigned institutions list + search.
  - `POST /api/v1/tracking/visits/check-in` — Check in at institution (server validates distance vs institution coords if set).
  - `POST /api/v1/tracking/visits/check-out` — Check out with `meetingNotes`, `leadStatusAfter`, `nextFollowUpDate` (updates `institutions.leadStatus`).
- **Admin Endpoints (`/api/v1/tracking/admin/*` — role `ADMIN`, `MANAGER`):**
  - `GET /api/v1/tracking/admin/live` — Read all active `tracking:live:*` keys from Redis (zero Postgres hit).
  - `GET /api/v1/tracking/admin/history?userId=&date=` — Route breadcrumbs for date/session.
  - `GET /api/v1/tracking/admin/sessions?date=&userId=` — Attendance & shift summary.
  - `GET /api/v1/tracking/admin/visits?date=&userId=&institutionId=` — Visit logs & notes.
  - `GET /api/v1/tracking/admin/reports?from=&to=` — Employee-wise performance (visits, conversions, hours, distance).
  - `CRUD /api/v1/tracking/admin/institutions` — Create/assign/update institutions.

---

## 13. Security & Privacy Considerations

1. **Bearer JWT + Refresh Rotation:** Short-lived access JWT (`15m–1h`) + hashed DB refresh tokens (`30d`) with immediate revocation on password change, role change, or termination.
2. **Duty-Scoped Tracking Only:** Mobile app & API must **reject** GPS uploads if no `ACTIVE` `employee_tracking_sessions` row exists (prevents off-duty surveillance).
3. **Mock Location Flagging:** Capture Android `Location.isFromMockProvider` (`isMocked`) on-device and store in `employee_location_history` for audit.
4. **CORS `PATCH` Fix:** Add `PATCH` to `Access-Control-Allow-Methods` in `apps/api/src/utils/cors.js`.
5. **Existing Security Gaps to Patch Alongside:** Lock down `apps/api/src/app/api/telephony/audit/route.js` (currently `isPublic: true`), add `policy` to `notifications/subscribe/route.js`, and add QStash signature verification to `breaks/check-limit/route.js`.
6. **Data Retention:** Auto-archive or purge `employee_location_history` older than 90 days (keep `employee_tracking_sessions` & `employee_visits` indefinitely).

---

## 14. Scalability Assessment (30s GPS Interval, 8 hrs/day, 30 days/month)

*Assumptions: 1 point/30s = 120 pts/hr = 960 pts/day = 28,800 pts/month per employee. ~250 bytes/row in Postgres (including indexes).*

| Employees | Raw Points / Day | Raw Points / Month | Unbatched Peak Writes/s | Batched (every 3 min = 6 pts) Req/s | Raw DB Growth / Month |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **20** | `19,200` | `576,000` | `0.67/s` | `0.11 req/s` | `~144 MB` |
| **50** | `48,000` | `1,440,000` | `1.67/s` | `0.28 req/s` | `~360 MB` |
| **100** | `96,000` | `2,880,000` | `3.33/s` | `0.56 req/s` | `~720 MB` |
| **500** | `480,000` | `14,400,000` | `16.67/s` | `2.78 req/s` | `~3.6 GB` |

- **Upstash Redis Commands (Batched every 3 min, 1 `SET` per batch + Admin map polling every 15s for 8h/day):**
  - 20–100 employees: `~150k–700k` commands/month (fits free/low Upstash tier).
  - 500 employees: `~2.5M` commands/month (needs Upstash Pay-As-You-Go).
- **Upgrade Triggers:**
  - **>100 employees:** Neon compute/storage scaling + mandatory 90-day archival of `employee_location_history`.
  - **>250–500 employees:** Separate `apps/api` scaling or dedicated Node tracking ingestion worker + connection pooling tuning.

---

## 15. Cost Estimation (Confirmed vs. Estimated)

> **Pricing Disclaimer:** Live provider plans/invoices for Skillyards' current VPS, Neon, and Upstash accounts are **`NOT VERIFIED`** in the repository. Estimates below use public list-price assumptions (USD/mo) as of 2026 and must be checked against actual billing dashboards.

### Confirmed Fixed / One-Time Costs
- **Google Play Developer Account:** `$25` one-time (required to publish Android APK/AAB, or `$0` if distributed internally via MDM/sideloaded APK).
- **Existing Infra (VPS, Neon, Upstash, Cloudflare R2, Resend):** Already active; exact current monthly spend is `NOT VERIFIED`.

### Estimated Additional Monthly Costs by Scale (30s capture, 3-min batch upload, 8h/day, 30d/mo)

| Cost Component | 20 Employees | 50 Employees | 100 Employees | 500 Employees | Notes / Assumptions |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **VPS Upgrade** | `$0` (existing) | `$0` (existing) | `$0–$12` | `$20–$40` | Assumes current VPS handles <=100 batched; 500 needs extra RAM/CPU. |
| **Neon Postgres Storage/Compute** | `$0–$19` | `$0–$19` | `$19–$35` | `$69–$120+` | Neon Launch (`~$19/mo`) covers initial GB; 500 emp adds `~3.6 GB/mo` without archival. |
| **Upstash Redis** | `$0` (Free tier) | `$0–$1` | `$1–$3` | `$5–$10` | Pay-as-you-go `~$0.20` per 100k commands. |
| **Maps (Admin + Mobile)** | `$0` (OSM/Leaflet) | `$0` (OSM/Leaflet) | `$0` (OSM/Leaflet) | `$0` (OSM/Leaflet) | **OpenStreetMap + Leaflet** = `$0`. Google Maps JS/Directions API would add `$50–$300+/mo` depending on map loads/routes unless using free `$200` credit carefully. |
| **EAS Build (Optional)** | `$0` (local/free) | `$0` | `$0–$19` | `$19–$99` | Local Android builds via Android Studio/CI = `$0`. |
| **Estimated Additional Total** | **`$0–$19/mo`** | **`$0–$20/mo`** | **`$20–$50/mo`** | **`$100–$250+/mo`** | Excludes one-time `$25` Play Store fee. |

---

## 16. Development Roadmap

1. **Phase 0 — Auth & DB Foundation (1–1.5 weeks)**
   - Add Bearer token support in `apps/api/src/lib/auth.js` + `PATCH` in `cors.js`.
   - Build `/api/auth/login`, `/refresh`, `/logout`, `/me`.
   - Add `institutions`, `employee_tracking_*`, and `refresh_tokens` schemas in `packages/db` + clean Drizzle migration.
2. **Phase 1 — Tracking & Institutions Backend API (1–1.5 weeks)**
   - Implement `/api/v1/tracking/*` (sessions, batch location ingestion + Redis live cache, visits check-in/out, institutions CRUD, admin live/history/reports).
3. **Phase 2 — Expo Android App (`apps/mobile`) (2–3 weeks)**
   - Expo Dev Build + TypeScript + `expo-secure-store` + `expo-sqlite` + `expo-location` + `expo-task-manager`.
   - Screens: Login, Duty Dashboard (Start/End Duty + foreground service + battery exemption prompt), Assigned Institutions, Check-In/Out + Meeting Notes + Lead Status, Offline Sync Queue indicator.
4. **Phase 3 — Admin Panel Field Operations Module (`apps/admin`) (1.5–2 weeks)**
   - Add `Field Operations` to `Sidebar.jsx` & `/field-sales` route.
   - Build Live Employee Map (Leaflet + OpenStreetMap + 10–15s Redis polling), Route Playback polyline, Attendance/Shift table, Institution Visit logs, Daily & Employee-wise Reports.
5. **Phase 4 — Field Testing & Hardening (1 week)**
   - Real-device testing on Vivo/Xiaomi/Samsung (Android 13/14/15), offline tunnel/dead-zone sync testing, 90-day location pruning cron.

---

## 17. Risks & Technical Limitations

1. **Android OEM Background Killing:** Vivo/Oppo/Xiaomi aggressively kill background tasks. Mitigation: mandatory foreground notification + in-app battery optimization exemption check + wake-up retry on app foreground.
2. **Next.js App Router ≠ Socket.IO Host:** Cannot host Socket.IO inside Next.js Route Handlers. Mitigation: use Upstash Redis live cache + Admin `10–15s` polling (or Redis-backed SSE).
3. **Neon WebSocket Contention:** Direct 30s single-point writes per user will exhaust connections at scale. Mitigation: mandatory 2–5 min batching on mobile.
4. **Migration Drift in `packages/db`:** `_journal.json` and SQL files are out of sync (`0020`, `0021`, `0025`, `job.js`). Mitigation: reconcile Drizzle journal or baseline before generating tracking migrations.
5. **`apps/admin` Direct DB Coupling:** Mixing direct `@repo/db` queries with `apps/api` calls causes duplicated business logic (e.g., `breaks.js`). Keep all new Field Sales logic strictly in `apps/api`.

---

## 18. Files & Directories Inspected

- **Root & Deployment:** `package.json`, `.github/workflows/deploy-vps.yml`, `.github/workflows/eod-cron.yml`, `apps/pdf-service/nixpacks.toml`, `docs/PRODUCTION_INFRASTRUCTURE_AUDIT.md`, `docs/BACKEND_ARCHITECTURE.md`.
- **Database (`packages/db`):** `package.json`, `drizzle.config.ts`, `src/index.js`, `src/client.js`, `src/schema/index.js`, `src/schema/{users,employees,enquiries,followUps,eodReports,breaks,leaves,counsellingSessions,callAnalyses,settings,chat,job,students,payments,plans,installments}.js`, `migrations/meta/_journal.json`.
- **Backend API (`apps/api`):** `package.json`, `next.config.mjs`, `src/proxy.js`, `src/utils/{cors,response}.js`, `src/lib/{auth,middleware,permissions,rateLimiter,ist}.js`, `src/app/api/{auth/send-reset-email,breaks/check-limit,cron/eod,eod,leaves,enquiries,conversations/[id]/events,channels/[id]/events,users/status,users/presence,telephony/audit,notifications/subscribe}/route.js`, `src/modules/chat/typing.store.js`, `src/modules/eod/eodProcessor.js`.
- **Admin (`apps/admin`):** `package.json`, `next.config.mjs`, `jsconfig.json`, `components.json`, `src/app/globals.css`, `src/middleware.js`, `src/lib/auth.js`, `src/actions/{auth,users,breaks,leaves,eod,calls,status,career}.js`, `src/components/layout/Sidebar.jsx`, `src/app/(authenticated)/layout.js`, `src/app/login/page.js`.
- **Microservices & Website:** `apps/ai-service/{package.json,src/server.js}`, `apps/pdf-service/{package.json,src/server.js}`, `apps/website/package.json`, `apps/cms/package.json`.

---

## 19. Open Questions & Missing Information (`NOT VERIFIED`)

1. **Live VPS Specs & `ecosystem.config.cjs` (`NOT VERIFIED`):** CPU cores, RAM, disk, PM2 cluster mode, and exact port mappings on `srv2205821` are not stored in the repo.
2. **Nginx Virtual Host Config (`NOT VERIFIED`):** Reverse proxy timeouts, SSL mode (Cloudflare Full/Strict vs Certbot), and static serving for `apps/cms/dist` are not in the repo.
3. **Current Billing Plans (`NOT VERIFIED`):** Active Neon, Upstash Redis/QStash, and VPS monthly tiers.
4. **Product Decisions Needed Before Phase 0:**
   - Map provider preference: **OpenStreetMap + Leaflet (`$0`)** vs **Google Maps (`$$`)**?
   - Distribution method: **Google Play Store (`$25`)** vs **Internal APK / MDM**?
   - Location retention window (recommended: **90 days** in Postgres, then purge/archive)?
   - Should `OUTSIDE_SALES` employees also get mobile access to `Breaks` and `EOD` in v1 (requires exposing `breaks` REST endpoints in `apps/api`)?
