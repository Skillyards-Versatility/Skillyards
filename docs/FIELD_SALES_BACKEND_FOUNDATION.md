# Skillyards Field Sales — Backend Foundation (Phase 1)

> **Status:** Implemented & Tested (Backend Only — No Mobile UI / Admin Map / Production DB Changes)
> **Date:** December 31, 2026
> **Scope:** Mobile Authentication, Refresh-Token Rotation, Device Registration, Drizzle DB Foundation, Safe Additive Migration, & Automated Tests.

---

## 1. Existing Architecture Discovered

- **Backend (`apps/api`):** Next.js `16.1.6` App Router Route Handlers wrapped in `createProtectedRoute` (`apps/api/src/lib/middleware.js`), backed by Neon Serverless PostgreSQL (`packages/db`, Drizzle ORM) and Upstash Redis (`apps/api/src/lib/rateLimiter.js`).
- **Web Auth (`apps/admin`):** Server Action `login()` (`apps/admin/src/actions/auth.js`) validates `bcryptjs` password hashes and sets an `httpOnly` `session` cookie (`HS256` JWT signed with `JWT_SECRET`).
- **Compatibility Gap Resolved:** `apps/api/src/lib/auth.js` previously only read `req.cookies.get("session")`, and `apps/api/src/utils/cors.js` omitted `PATCH` from `Access-Control-Allow-Methods`. Both are now updated while preserving existing web cookie behavior.

---

## 2. Authentication Architecture & Mobile Flow

- **Dual-Mode Auth in `apps/api/src/lib/auth.js`:**
  - `Authorization: Bearer <token>` → Verified via `verifyMobileAccessToken()` (`HS256`, `iss: "skillyards-api"`, `aud: "skillyards-mobile"`, `tokenType: "mobile_access"`).
  - `session` cookie → Verified via existing `decrypt()` (unchanged for `apps/admin` and `apps/website`).
- **Role Restriction:** Mobile `/api/v1/auth/*` and `/api/v1/devices/*` endpoints strictly require `role === "OUTSIDE_SALES"`.

### Access-Token & Refresh-Token Lifecycle
1. **Access Token:** Short-lived `HS256` JWT (`15 minutes` / `900s`) with `{ userId, role, tokenType: "mobile_access", iss, aud }`.
2. **Refresh Token:** `48` cryptographically random bytes (`base64url`). Only its **SHA-256 hex digest** (`token_hash`) is stored in `mobile_refresh_tokens` (`30 days` TTL).
3. **Rotation & Reuse Detection:** `POST /api/v1/auth/refresh` issues a new refresh token, marks the old token `revoked_at` + `replaced_by_token_id`, and returns a new 15-minute access token. If an already-revoked token is replayed, **all active refresh tokens for that user are immediately revoked** (`REFRESH_TOKEN_REUSED`).
4. **Revocation:** `POST /api/v1/auth/logout` revokes the submitted refresh token. `DELETE /api/v1/devices/:id` revokes both the device and any active refresh tokens bound to that device.

---

## 3. Device Registration Flow

- Employees authenticate with `Bearer <accessToken>` and call `POST /api/v1/devices/register`.
- `userId` is derived strictly from `ctx.session.userId` (never from request body).
- Registration is **idempotent** on `(user_id, device_identifier)`: repeated calls update metadata (`deviceName`, `osVersion`, `appVersion`, `lastActiveAt`) and re-activate if previously revoked.
- `GET /api/v1/devices` lists only the authenticated employee's devices (`?includeRevoked=true` optional).
- `DELETE /api/v1/devices/:id` enforces `user_id = ctx.session.userId`, marks `is_active = false`, sets `revoked_at`, and revokes bound refresh tokens.

---

## 4. Database Tables & Relationships (`packages/db/src/schema/fieldSales.js`)

| Table | Purpose | Key Foreign Keys & Constraints |
| :--- | :--- | :--- |
| `employee_tracking_devices` | Registered mobile devices | `user_id → users.id (cascade)`; unique `(user_id, device_identifier)`; idx `(user_id, is_active)` |
| `employee_tracking_sessions` | Duty/tracking sessions (future Phase 2) | `employee_id → users.id (cascade)`, `device_id → employee_tracking_devices.id (set null)`; idx `(employee_id, status)`, `(started_at)` |
| `employee_location_history` | Historical GPS breadcrumbs (future Phase 2) | `employee_id → users.id`, `session_id → employee_tracking_sessions.id (cascade)`, `device_id → ... (set null)`; idx `(session_id, captured_at)`, `(employee_id, captured_at)` |
| `institutions` | Visited schools/colleges/clients (future Phase 2) | `created_by → users.id (set null)`; idx `(is_active, name)`, `(created_by)` |
| `employee_visits` | Institution check-in/out records (future Phase 2) | `employee_id → users.id (cascade)`, `session_id → ... (set null)`, `institution_id → institutions.id (restrict — preserves history if deactivated)` |
| `mobile_refresh_tokens` | Hashed mobile refresh tokens | `user_id → users.id (cascade)`, `device_id → ... (set null)`, unique `token_hash`; idx `(user_id)`, `(device_id)` |

---

## 5. API Endpoint Documentation

### `POST /api/v1/auth/login`
**Request:**
```json
{
  "email": "field.rep@skillyards.in",
  "password": "********",
  "deviceId": "optional-registered-device-uuid"
}
```
**Response (`200`):**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "accessToken": "<jwt>",
    "refreshToken": "<opaque-token>",
    "tokenType": "Bearer",
    "expiresIn": 900,
    "user": {
      "id": "uuid",
      "name": "Field Rep",
      "email": "field.rep@skillyards.in",
      "role": "OUTSIDE_SALES",
      "team": "outside_sales",
      "phone": "+91..."
    }
  }
}
```

### `POST /api/v1/auth/refresh`
**Request:** `{ "refreshToken": "<opaque-token>" }`
**Response (`200`):** `{ "success": true, "message": "Token refreshed successfully", "data": { "accessToken", "refreshToken", "tokenType": "Bearer", "expiresIn": 900, "user" } }`

### `POST /api/v1/auth/logout` *(Requires `Authorization: Bearer <accessToken>`)*
**Request:** `{ "refreshToken": "<opaque-token>" }`
**Response (`200`):** `{ "success": true, "message": "Logged out successfully", "data": {} }`

### `GET /api/v1/auth/me` *(Requires `Authorization: Bearer <accessToken>`)*
**Response (`200`):** `{ "success": true, "message": "Authenticated employee fetched", "data": { "user": { "id", "name", "email", "role", "team", "phone" } } }`

### `POST /api/v1/devices/register` *(Requires `Authorization: Bearer <accessToken>`)*
**Request:**
```json
{
  "deviceIdentifier": "android-hardware-id",
  "deviceName": "Vivo 1806",
  "platform": "android",
  "osVersion": "14",
  "appVersion": "1.0.0"
}
```
**Response (`201` / `200`):** `{ "success": true, "message": "Device registered successfully", "data": { "device": { "id", "deviceIdentifier", "deviceName", "platform", "osVersion", "appVersion", "isActive": true, "registeredAt", "lastActiveAt", "revokedAt": null } } }`

### `GET /api/v1/devices` *(Requires `Authorization: Bearer <accessToken>`)*
**Response (`200`):** `{ "success": true, "message": "Devices fetched successfully", "data": { "devices": [...] } }`

### `DELETE /api/v1/devices/:id` *(Requires `Authorization: Bearer <accessToken>`)*
**Response (`200`):** `{ "success": true, "message": "Device revoked successfully", "data": { "device": { "id", "isActive": false, "revokedAt": "..." } } }`

---

## 6. Security Measures

- **Rate Limiting:** `mobile-auth-login` (`10/min`, `30/hr`, `100/day`), `mobile-auth-refresh` (`20/min`, `120/hr`, `500/day`), and default route rate limits via Upstash Redis (`createProtectedRoute`).
- **Role & Ownership Enforcement:** `isAuthorizedMobileRole` restricts mobile endpoints to `OUTSIDE_SALES`; device routes scope all queries/updates by `ctx.session.userId`.
- **No Secret Leakage:** `sanitizeUser` & `serializeDevice` strip `password`, `resetToken`, and internal fields; refresh tokens stored only as SHA-256 hashes.

---

## 7. Migration Strategy & Safety Assessment

- **Existing Drift Observed:** `packages/db/migrations/` has duplicate prefixes (`0021_*`, `0025_*`), a tag mismatch at `idx: 20` (`0020_noisy_raider` vs `0020_demonic_pestilence.sql`), and `job.js` pushed without a SQL file.
- **Safe Strategy Applied:** Created `packages/db/migrations/0027_field_sales_foundation.sql` using purely additive `CREATE TABLE IF NOT EXISTS` and `CREATE INDEX IF NOT EXISTS` statements, registered as `idx: 27` in `packages/db/migrations/meta/_journal.json`.
- **Execution Note:** Do **not** run `drizzle-kit push` blindly on production. Apply `0027_field_sales_foundation.sql` directly via `psql` or a targeted Node migration runner after verifying staging.

---

## 8. Environment Variables Required

- `DATABASE_URL` — Neon PostgreSQL connection string.
- `JWT_SECRET` — Shared HS256 signing secret (already used by `apps/api` and `apps/admin`).
- `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` — Distributed rate limiting (in-memory fallback in local dev).

---

## 9. Test Results & Verification Review

### A. Security Review & Hardening Applied
1. **Isolated Mobile JWT Secret (`apps/api/src/lib/auth.js`):**
   - Added `getMobileSigningKey()` using `process.env.MOBILE_JWT_SECRET || process.env.JWT_SECRET`. Set a dedicated `MOBILE_JWT_SECRET` in staging/production `.env` so mobile tokens are cryptographically isolated from web `session` cookies.
2. **Bearer Precedence & No Cookie Fallback:**
   - Verified in `getRequestContext()` (`apps/api/src/lib/auth.js`): when an `Authorization: Bearer <token>` header is present, an invalid or expired Bearer token returns `session: null` (`authMethod: "bearer"`) and **never** falls back to the `session` cookie.
3. **Device Binding & Revocation (`login/route.js`, `refresh/route.js`, `devices/[id]/route.js`):**
   - Fixed `login/route.js` to scope optional `deviceId` lookup by `and(eq(id, deviceId), eq(userId, user.id))` (preventing cross-employee device binding).
   - Updated `refresh/route.js` to verify `device.isActive && !device.revokedAt` when a refresh token is bound to a device.
   - Fixed `devices/[id]/route.js` handler signature from `{ params, ctx }` to `{ context, ctx }` to match `createProtectedRoute` (`apps/api/src/lib/middleware.js:133`), which previously caused a `500` on `DELETE`.

### B. Refresh-Token Concurrency Findings
- `POST /api/v1/auth/refresh` (`apps/api/src/app/api/v1/auth/refresh/route.js`) now executes inside `db.transaction(async (tx) => ...)` using an **atomic compare-and-swap** `UPDATE mobile_refresh_tokens SET revoked_at = now WHERE id = ... AND revoked_at IS NULL RETURNING *`.
- Under simultaneous `Promise.all` refresh requests with the same token, **only one** request succeeds (`200`); the concurrent runner receives `401 REFRESH_TOKEN_REUSED` and revokes all active tokens for that user.

### C. Migration Verification & Staging Procedure (`0027_field_sales_foundation.sql`)
- Verified all 6 tables (`employee_tracking_devices`, `employee_tracking_sessions`, `employee_location_history`, `institutions`, `employee_visits`, `mobile_refresh_tokens`), all 10 FKs (including `institutions -> employee_visits ON DELETE RESTRICT` to preserve historical visits), unique index `etd_user_device_uidx`, unique `token_hash`, and all 12 indexes.
- **Staging Migration Procedure (Do NOT run `drizzle-kit push` against prod):**
  1. Backup staging DB / verify Neon branch snapshot.
  2. Apply `packages/db/migrations/0027_field_sales_foundation.sql` directly via `psql "$STAGING_DATABASE_URL" -f packages/db/migrations/0027_field_sales_foundation.sql`.
  3. Verify tables & indexes exist via `\dt employee_*` / `\dt institutions` / `\dt mobile_refresh_tokens`.
  4. Run smoke test against staging API (`/api/v1/auth/login`, `/me`, `/refresh`, `/devices/register`).

### D. Automated Unit & HTTP Integration Test Results
Executed `cd apps/api && node --import ./tests/alias-loader.mjs --test tests/fieldSalesFoundation.test.mjs tests/fieldSalesIntegration.test.mjs`:
- **4 suites, 16 tests, 16 passed, 0 failed** (using an in-memory Drizzle `db` stub for HTTP handler isolation — zero production DB writes):
  - `fieldSalesFoundation.test.mjs` (**10/10 passed**): Bearer JWT sign/verify, expiry rejection, web `session` cookie compatibility, `OUTSIDE_SALES` role restriction, SHA-256 refresh hashing, Zod schemas, response envelopes, device validation/serialization, Drizzle schema FKs/indexes, and `0027` SQL verification.
  - `fieldSalesIntegration.test.mjs` (**6/6 passed**): Actual `login`, `/me`, `refresh`, `logout`, `devices/register`, `devices` list, `devices/[id]` revoke HTTP handlers, invalid Bearer non-fallback, **concurrent `Promise.all` refresh race**, replay revocation, cross-employee `404` isolation, revoked-device refresh rejection, web cookie regression, and CORS `PATCH` + `Authorization` headers.
- **Unverified against Live DB:** Real PostgreSQL/Neon roundtrips for the new tables remain unverified until `0027_field_sales_foundation.sql` is applied to staging.

### E. Remaining Blockers Before Mobile Integration
1. Set a dedicated `MOBILE_JWT_SECRET` in staging/production `apps/api/.env`.
2. Apply `0027_field_sales_foundation.sql` to staging Neon DB and run live smoke test.
3. Confirm at least one `OUTSIDE_SALES` test account exists in staging `users` table.

---

## 10. Remaining Work for Phase 2

1. Apply `0027_field_sales_foundation.sql` to Neon DB.
2. Implement `/api/v1/tracking/sessions/*`, `/locations/batch`, `/visits/*`, `/institutions/*`, and `/admin/*` endpoints + Redis live-location cache.
3. Build Expo Development Build Android app (`apps/mobile`) and Admin Panel Field Operations dashboard (`apps/admin`).
