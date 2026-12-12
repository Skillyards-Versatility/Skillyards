# Skillyards production infrastructure audit and fix plan

**12 December 2026 IST · Repository snapshot `b0e5757` · Read-only investigation**

**Local remediation update.** The findings and route inventory below describe the audited snapshot. Subsequent workspace changes add internal API routing for Admin server calls and Website enquiry and test validation, split student and file read budgets, remove embedded database URLs and the default JWT secret, remove the enquiry direct-write fallback, and harden wrapped API errors and file access. EOD workflow invocations now queue within one concurrency group. Deploy with the same configured `JWT_SECRET` on Admin and API, and set `INTERNAL_API_URL` only after checking the local listener and public-operation rate scopes. Credential revocation, production smoke tests, full write idempotency, trusted proxy configuration, remaining file classes, and network/database investigation are open.

## A. Executive summary

- Admin API routes share a 10-request allowance per 15-second fixed window for the same user and resource scope. Dashboard and student-list renders use seven requests between them. Photos, polling, and navigation can consume the same allowance. Prior logs confirm this policy returned 429s. Request-level evidence is needed to attribute individual failures.
- Admin and Website server code can reach the co-located API via its public hostname. That adds an external DNS, TLS, and proxy path to otherwise local work. Earlier file resets and test-validation connect timeouts are consistent with this design.
- Website timeout cause remains open. Fresh public IPv4, IPv6, HTTP/1.1 and HTTP/2 requests completed successfully during one sample. Earlier direct-origin and edge results show a real timing gap in those samples, with insufficient evidence to isolate the failing network segment.
- Source contains Neon connection strings with embedded credentials. Rotate or revoke them first. The Website enquiry fallback also writes directly to PostgreSQL after upstream rejection or uncertainty, bypassing API controls and risking duplicate leads.

**Evidence scope.** Source reviewed locally. Public and direct-origin HTTPS probed from this session. VPS port 22 responded, but SSH rejected the available key for the attempted account. Deployed revision, PM2 environment and process counts, live Nginx config and logs, Redis mode, Neon metrics, and current host health remain unverified. Historical measurements and logs below are from the supplied brief. No production writes, service reloads, or cron invocations performed.

## B. Verified findings and root-cause matrix

Confidence applies to the mechanism and evidence identified in each row.

| ID | Severity | Confidence | Evidence and impact |
|---|---|---|---|
| F1 | High | Confirmed | [API middleware](../apps/api/src/lib/middleware.js#L65) omits method and route in the default key. [Limiter](../apps/api/src/lib/rateLimiter.js#L184) sets 10/15s. Prior `RATE_LIMIT_EXCEEDED` logs show real throttling. Exact browser request sequences remain uncorrelated. |
| F2 | High | Confirmed design, strong indication for reported failures | [Admin URL config](../apps/admin/src/lib/api.js) defaults to public HTTPS in production and prefers the public variable. [File proxy](../apps/admin/src/app/files/%5B...key%5D/route.js) forwards cookies via that base. Prior `ECONNRESET` and upstream-header timeouts affect Admin files. R2 and connection timing remain open. |
| F3 | High | Confirmed design, strong indication for reported failures | [Website test start](../apps/website/src/app/test/start/page.jsx#L15) blocks rendering on validation and redirects after transport failure, 429, or invalid lead. Prior logged IPv6 port 443 connect timeout implicates that request's outbound connection. |
| F4 | Critical | Confirmed source exposure, credential validity unverified | [Contact submit](../apps/website/src/app/api/contact-submit/route.js#L4) and [migration scripts](../packages/db/src) embed credentialed DB URLs. Treat them as exposed. Current use and access history require Neon verification. |
| F5 | High | Confirmed | [Contact submit fallback](../apps/website/src/app/api/contact-submit/route.js#L58) runs when upstream supplies no usable success payload, including rejection and connection failure. It skips API rate limits and can insert twice after an upstream commit with a lost/unusable response. |
| F6 | High | Confirmed authorization scope | [API file handler](../apps/api/src/app/api/files/%5B...key%5D/route.js#L49) accepts any authenticated user and loads the requested R2 key. No object-level owner/role check appears here. File policy and cache rules need review for student, staff, and receipt data. |
| F7 | High | Unverified root cause | Historical edge TTFB of 10–24 s and 30–45 s timeouts versus fast direct origin establish an observed path difference. Fresh spot checks completed. Visitor, edge, origin path and historical origin workload remain candidates. |
| F8 | Medium | Confirmed code, latency contribution unverified | [EOD actions](../apps/admin/src/actions/eod.js), [status actions](../apps/admin/src/actions/status.js) and [profile actions](../apps/admin/src/actions/profile.js) include direct JSON parsing. A gateway HTML response can surface as `Unexpected token '<'` and hide the original HTTP status. |
| F9 | Medium | Confirmed query shape, latency contribution unverified | [Student repository](../apps/api/src/modules/students/student.repository.js#L65) joins and groups payments before pagination. Dashboard runs this twice with different filters. Stats separately aggregate collections, counts, and fees. |
| F10 | High | Confirmed source risks, live settings unverified | [API JWT verifier](../apps/api/src/lib/auth.js#L4) has a hardcoded fallback signing secret. [Limiter middleware](../apps/api/src/lib/middleware.js#L68) consumes the first forwarded IP. Production impact depends on secret presence, proxy header normalization, and listener exposure. |
| F11 | Medium | Confirmed code, failures unverified | [EOD workflow](../.github/workflows/eod-cron.yml) calls public API over HTTPS with no explicit time budget. [Cron route](../apps/api/src/app/api/cron/eod/route.js) accepts GET and POST and compares against an interpolated secret. [Processor](../apps/api/src/modules/eod/eodProcessor.js) marks delivery after sending, leaving concurrent runs or ambiguous retries a duplicate-delivery risk. |

## C. Admin rate-limit audit

| API route | Method | Limit | Key strategy and scope | Potential issue |
|---|---|---|---|---|
| `/api/enquiries` | POST | 10/min, 60/hour, 300/day, global 2,000/hour | `enquiries`, user/resource or IP | Website fallback can skip policy. |
| `/api/test/result` | GET | 30/min, 300/hour, 1,000/day | `test-result`, user/resource or IP | Shared egress can pool visitors. |
| `/api/test/start` | POST | 10/min, 60/hour, 200/day, global 1,000/hour | `test-start`, user/resource or IP | Preserve write protection. |
| `/api/test/validate` | GET | 30/min, 300/hour, 1,000/day | `test-validate`, user/resource or IP | SSR can pool visitors under egress IP or `anon`. |
| `/api/test/submit` | POST | 5/min, 20/hour, 50/day, global 1,000/hour | `test-submit`, user/resource or IP | Needs retry-safe submission. |
| `/api/test/register` | POST | 5/min, 20/hour, 100/day, global 1,000/hour | `test-register`, user/resource or IP | Shared networks can hit anonymous caps. |
| `/api/auth/send-reset-email` | POST | 5/min, 20/hour, 50/day, global 200/hour. Recipient cap also configured at 3/day. | `reset-email`, user/resource or IP, plus recipient guard | Preserve visitor identity across Admin server action and handle Redis outage explicitly. |
| Other wrapped methods | See appendix | 10/15s | `api`, user plus `params.id` or `global`. Anonymous uses forwarded IP or `anon`. | Cross-route and cross-method contention. Global Next proxy handles CORS. It applies no rate limit to standalone handlers. |

**How requests count.** Wrapper resolves session and rejects missing auth on protected routes before incrementing. Resource loading and authorization follow rate limiting, so authenticated denials can consume allowance. CORS preflight returns before limiting. A browser request and SSR request carrying the same valid cookie share Redis keys whenever prefix, resource scope, and time window match. Memory counters are process-local and reset with each instance. Missing Redis config or initialization failure selects memory. Runtime Redis increment or expiry errors log and fail open. Each Redis layer is sequential, with a separate expiry call on the first increment. HTTP 429 sets rounded-up `Retry-After` seconds. Memory computes retry from entry TTL and can overstate the time until the fixed-window rollover. Inspect [middleware](../apps/api/src/lib/middleware.js), [limiter](../apps/api/src/lib/rateLimiter.js) and [CORS proxy](../apps/api/src/proxy.js).

**Fan-out.** [Dashboard](../apps/admin/src/app/(authenticated)/dashboard/page.js#L43) starts three calls per render: stats and two differently filtered student lists. Its transaction-labelled table derives from one student-list response. There is no separate transaction fetch in this path. [Students list](../apps/admin/src/app/(authenticated)/students/page.js#L75) starts four: students, batches, courses, and stats. [Student detail](../apps/admin/src/app/(authenticated)/students/%5Bid%5D/page.js#L29) starts detail and batches. Photos add one API request per uncached file. Dashboard refresh, filters, and subsequent navigation can repeat server requests. Repeated dashboard/students stats calls and the overlap of query work are visible in source. Initial browser totals, prefetch behavior, image cache hits, retries, and repeated renders need a production-build HAR plus API correlation. Three dashboard calls alone fit the burst.

**Target policy.** Give authenticated reads route-group, user-scoped budgets sized from observed fan-out. Put authenticated writes in separate, tighter operation budgets. Preserve assessment scopes and add application idempotency for writes. Use trusted IP, account or recipient keys and aggregate caps for auth/public abuse controls. Give authenticated internal jobs their own service-and-operation scope. Retain regular RBAC on user-initiated loopback requests. Use a bounded Upstash deadline and atomic increment/expiry. Define and alert on degraded policy per route class, with stricter behavior for costly or abuse-prone operations. Normalize visitor identity at a trusted ingress, overwrite incoming forwarding headers there, and preserve attribution through trusted server hops. Use staging to test 429 rollover, backend loss, and per-user isolation.

## D. Internal API communication

Introduce server-only `INTERNAL_API_URL` for the co-located backend, with `http://127.0.0.1:3000` as the verified deployment target once listener checks pass. Keep browser configuration separate. Preserve session cookie forwarding, route policy, required signed credentials, request IDs, method, query and body. Use route-local deadlines and ensure forwarded client attribution comes from a trusted hop.

| Server entry point | Calls or routing to migrate |
|---|---|
| Admin `src/app/(authenticated)/dashboard/page.js` | Student stats and both student lists |
| Admin `src/app/(authenticated)/students/page.js` | Students, batches, stats directly and courses through the server action |
| Admin `src/app/(authenticated)/students/[id]/page.js` | Student detail and batches via action |
| Admin `src/app/files/[...key]/route.js` | Streaming R2 file proxy via API. Retain cookie and status. Preserve safe headers including `Retry-After`. Reassess private caching for sensitive files. |
| Admin `src/actions/batch.js`, `course.js`, `student.js` | Batch/course reads and writes, student CRUD, batch completion, plans, payments and photo uploads |
| Admin `src/actions/auth.js`, `calls.js` | Reset email and telephony presign. Preserve public object upload URL returned by presign. AI audit uses a separate service. |
| Admin `src/actions/profile.js`, `status.js`, `leaves.js` | Avatar, status and leave operations |
| Admin `src/actions/counselling.js`, `eod.js` | Counselling sessions, EOD submission/history/analytics/mine, screenshot and manual trigger |
| Admin `next.config.mjs` | Public-backed `/api/:path*` and `/files/:path*` rewrites. Map callers and local-handler precedence in a production build. Route generic API traffic through approved internal destinations and use one authenticated file proxy. Test cookies, streaming and uploads. |
| Website `src/app/test/start/page.jsx` | Validation GET. Preserve visitor-specific admission controls and distinguish invalid/expired lead from upstream outage. |
| Website `src/app/api/contact-submit/route.js` | Enquiry POST. Remove direct database fallback after an API-only path and retry-safe acceptance are in place. |

**External consumers.** Keep public API URLs for Admin `TransactionTable.jsx` receipt calls and `calls-client.js` audit/playback, Website registration, quiz start/submit, result and winter theme. Admin push registration passes the subscription to a server action. The push helper’s public API import is unused. `breaks.js` publishes a public callback URL for QStash. GitHub EOD cron also requires public routing while it runs on a hosted runner. VAPID and reCAPTCHA site keys are intentionally public. Confirm build artifacts contain neither server URLs nor private keys and inspect env presence without dumping values.

## E. Website and VPS performance

### Network observations

| Path | HTTP | TTFB | Total | Evidence |
|---|---:|---:|---:|---|
| Loopback Next.js :3001 | 200 | 4.7 ms | 4.8 ms | Historical |
| Loopback Nginx apex | 308 | 23.8 ms | — | Historical |
| Loopback Nginx www | 200 | — | — | Historical |
| Direct origin www | 200 | ~10 ms | ~11 ms | Historical |
| Proxied www | intermittent 200 | ~10–24 s | up to 30–45 s timeout | Historical |
| Direct origin www over HTTP/1.1 | 200 | 174 ms | 310 ms | Fresh IPv4, pinned origin, TLS verification disabled for this probe |
| Proxied www over HTTP/2 | 200 | 938 ms | 1,539 ms | Fresh IPv4, TLS at 354 ms |
| Proxied www over HTTP/1.1 | 200 | 852 ms | 1,322 ms | Fresh IPv4, TLS at 299 ms |
| Proxied www over HTTP/2 | 200 | 843 ms | 1,266 ms | Fresh IPv6, TLS at 302 ms |
| Proxied apex over HTTP/2 | 308 | 954 ms | 954 ms | Fresh IPv4, single hop |
| Proxied API root over HTTP/2 | 404 | 904 ms | 911 ms | Fresh IPv4, hostname path reached. API health untested. |
| Proxied CMS root over HTTP/2 | 200 | 922 ms | 929 ms | Fresh IPv4, local CMS port unknown |

Fresh requests used one vantage, a 12-second cap, and no production credentials. HTTP/3, certificate chain at the direct origin, cache disposition, DNS record inventory and intermittent behavior across ISPs require more samples. Prior desktop TLS stalled after Server Hello, before HTTP. Correlate desktop and VPS captures for a fresh reproduction before changing TLS, MTU, Cloudflare proxying, or protocol settings. Current provider, visitor route and edge-to-origin settings remain unverified.

### Nginx, SSR, and assets

- Historical 499 on a Sanity-backed `/_next/image` means the downstream connection closed. Measure cache hits and misses, image fetch/transform time, bytes and transfer time. Trace it separately from homepage document load. [Website image config](../apps/website/next.config.mjs) allows remote media from Sanity and other named hosts. Tighten origin/project/path allowlists where existing images permit. Validate that remote redirects and private-address fetching remain restricted. File proxy targets the fixed API path and R2 key instead of making an arbitrary user-selected URL request.
- [Homepage](../apps/website/src/app/page.js) declares daily revalidation and waits on Sanity batches, FAQs and review data. [BlogSection](../apps/website/src/components/homepage/BlogSection.jsx) adds Sanity work. Compare warm documents with revalidation and cold image paths. Measure dependency wait separately and set fallback/deadline per section if it drives tail latency. Treat slow SSR as a path-specific hypothesis pending traces.
- Prior upstream-header timeouts identify Nginx waiting on Admin :3002, including photo requests. Break down Admin → API connect, API middleware/Redis, and R2 first-byte and stream timings. Review effective upstream maps, connect/read/send timeouts, buffering, HTTP/2, TLS, connection reuse and log config using read-only VPS access. Live mappings remain pending for Website :3001, Admin :3002, API :3000, PDF :3004 and CMS port. Port assignments except CMS come from the brief. The repository defines CMS as Sanity Studio and the PDF service defaults to port 3001 unless its runtime `PORT` is set.
- Historical TCP counters imply about 0.49% retransmissions per outbound segment across the server lifetime. Uncorrelated capture showed SACKs and retries. During paired probes capture per-flow `ss -ti` and matched packet traces at visitor and VPS, then compare MSS, PMTU, RTT/RTO, congestion window, duplicate ACKs, retransmits and interface drops. Use `ip route get`, `ip -s link` and `tracepath` from applicable nodes. Avoid drawing path conclusions from cumulative counters or an empty socket snapshot.
- Prior VPS readings showed low load, about 6.3 GB available RAM, and low sampled Website event-loop latency. Disk figures conflict. Verify `df -hT`, `df -i`, `free -h`, `uptime`, listener binds and PM2 uptime, restarts, worker counts and RSS. Sample event-loop p95, open FDs, socket states, CPU and memory over failures. Compare presence and source of config in deployed build, PM2 environment, ecosystem config and app env files with values masked. Confirm PDF and other internal ports are private. Current process/dependency metrics remain pending.

### Proposed diagnostic log

Add at a future approved rollout. Put the format in Nginx `http` context and attach a short-lived access log to the affected virtual hosts. Use path and method without query values. Record raw client IP only in a restricted temporary log if needed for the trust audit. Use trusted edge data after validating ingress. [Nginx log module](https://nginx.org/en/docs/http/ngx_http_log_module.html), [Nginx upstream variables](https://nginx.org/en/docs/http/ngx_http_upstream_module.html), [Cloudflare diagnostic headers](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-error-headers/)

```nginx
log_format skillyards_diag escape=json
    '{"utc":"$time_iso8601","host":"$host","method":"$request_method",'
    '"path":"$uri","id":"$request_id","ray":"$http_cf_ray",'
    '"status":"$status","upstream_status":"$upstream_status",'
    '"request_s":"$request_time","upstream_s":"$upstream_response_time",'
    '"connect_s":"$upstream_connect_time","header_s":"$upstream_header_time"}';
# Affected server block
access_log /var/log/nginx/skillyards-diag.log skillyards_diag;
```

Create/overwrite request IDs at trusted ingress, forward into Admin/API, and return them to clients on success and failure. API context already reads `x-request-id` or creates a UUID. Current end-to-end propagation is unverified. In future samples record DNS, TCP, TLS, TTFB, HTTP, cache status and Ray ID together. A handshake stall may supply no HTTP metadata, so correlate via timestamp and packet capture. Use Cloudflare logs and origin access entries to distinguish edge-generated and forwarded errors.

## F. Fix sequence and verification

| Priority | Work | Acceptance and rollback |
|---|---|---|
| P0 | Rotate or revoke embedded Neon credentials. Update legitimate consumers using secret storage, remove hardcoded URLs, audit access and history, and require JWT and cron secrets at startup. Prioritize checking which old credentials and defaults are active. | Consumers work with new scoped credentials and old credentials fail. Use replacement credentials for rollback. |
| P0 | Replace enquiry direct-write fallback with one controlled path and an idempotency key. Preserve validation and rate-limit responses. Add file-object RBAC and sensitive cache policy. | Rejection produces no insert. Retry after lost response returns the original lead. Documented file classes pass authorized/unauthorized staging checks. |
| P1 | Add correlation, collect a representative baseline and compare local API latency with public path. Deploy server-only URL to Admin file/read flows first, then remaining actions/rewrites and Website SSR. | Admin traces show loopback and intact auth. File streaming, 401/403/429, uploads and Website test start pass. Toggle server base back to prior public URL if deployment regresses. |
| P1 | Split rate budgets by operation and user/service, fix trusted visitor forwarding and Redis timeout/expiry behavior. Derive caps from observed legitimate and abuse traffic. | Dashboard, Students, and photos complete on representative navigation without incidental 429s. Staging confirms intended throttling, Redis failure behavior and preflight. Keep previous config for rollback. |
| P1 | Build a common server/client error contract. Use status and content type before parsing, stable `code`, message and request ID, and preserve `Retry-After`. Distinguish 401 reauth, 403 denied, 429 wait, 500 app, 502/reset or invalid upstream, 503 unavailable, 504/deadline. Log structured causes for DNS and socket errors. | HTML gateway responses produce actionable status and ID. Retry eligible reads within deadline, honor 429 delay, and gate write retries on idempotency. Dashboard renders successful sections when one dependency fails. |
| P1 investigation | Reproduce Website failure from impacted ISP and alternate vantage. Pair IPv4/IPv6, TLS and HTTP version checks, and direct-origin, local Nginx and local Next samples within the same interval. Capture same-window origin, network and cache evidence. | Identify the failing stage with matched timestamps, Ray IDs and relevant flows. Change only the measured bottleneck and compare pre/post p50, p95 and timeout rate across paths. |
| P2 | Profile Neon and Redis independently. The shared DB client creates a Neon WebSocket pool per process using `DATABASE_URL`. Check query calls, rows and execution time via existing Neon insights or `pg_stat_statements`, pool wait and worker count, slow transactions and Redis call latency. Compare student filters using read-only `EXPLAIN` first. | Verify installed indexes against schema and plans. Test paging students before payment aggregation, stable date/ID ordering, selective indexes or cursor pagination where justified. Preserve finance totals across filters. Bound list inputs and payloads. No N+1 or pool exhaustion confirmed by this audit. |
| P2 | Harden [EOD cron](../.github/workflows/eod-cron.yml) and release workflow. Keep 23:59 IST Mon–Sat. Add HTTP connect/total deadlines and observable outcome, with execution claims or provider idempotency before retry. Reject missing cron secret, use POST, serialize runs by report date/team, and retain a deliberate manual rerun flow. Add deployed SHA and health checks per app before considering deploy successful. | Dry-run in staging across duplicate, concurrent and partial delivery cases. Compare counts and provider delivery IDs. Retain last known good app artifact. Avoid manual production triggers during verification. |

## Appendix. Default rate-limit route inventory

Every method below uses `prefix=api`, burst 10 per 15 seconds, and the wrapper identity described in section C. Methods listed with `[id]` use that resource ID when authenticated. Named params such as `[...key]` use the global user scope because the middleware reads only `params.id`. Rows contain public, internal or session policy as declared in the wrapper. Check policy functions for any additional restrictions. Standalone handlers, including EOD cron, sit outside this inventory and enforce their own controls.

| Route | Methods | Scope |
|---|---|---|
| `/api/admin/eod/trigger` | POST | Session/user |
| `/api/batches/[id]/complete` | POST | Session/user |
| `/api/batches/[id]` | PATCH | Session/user |
| `/api/batches` | GET, POST | Session/user |
| `/api/channels/[id]/events` | GET | Session/user |
| `/api/channels/[id]/join` | POST | Session/user |
| `/api/channels/[id]/messages` | GET | Session/user |
| `/api/channels/[id]` | GET, PUT, DELETE | Session/user |
| `/api/channels` | GET, POST | Session/user |
| `/api/chat/upload` | POST | Session/user |
| `/api/conversations/[id]/events` | GET | Session/user |
| `/api/conversations/[id]/messages` | GET | Session/user |
| `/api/conversations/[id]/typing` | POST | Session/user |
| `/api/conversations` | GET, POST | Session/user |
| `/api/counselling-sessions/[id]` | DELETE, PUT | Session/user |
| `/api/counselling-sessions` | GET, POST | Session/user |
| `/api/counselling-sessions/upload` | POST | Session/user |
| `/api/courses/[id]` | PATCH | Session/user |
| `/api/courses` | GET, POST | Session/user |
| `/api/enquiries` | GET | Session/user |
| `/api/eod/analytics` | GET | Session/user |
| `/api/eod/history` | GET | Session/user |
| `/api/eod/mine` | GET | Session/user |
| `/api/eod` | POST, GET, PUT | Session/user |
| `/api/eod/screenshot` | POST | Session/user |
| `/api/files/[...key]` | GET | Session/user |
| `/api/health` | GET | Public/user or IP |
| `/api/internal/receipt/complete` | POST | Internal service/IP |
| `/api/leaves/[id]` | PATCH | Session/user |
| `/api/leaves` | POST, GET | Session/user |
| `/api/messages/[id]/reactions` | GET, POST, DELETE | Session/user |
| `/api/messages/[id]/replies` | GET | Session/user |
| `/api/messages/[id]` | GET, PUT, DELETE | Session/user |
| `/api/messages` | POST | Session/user |
| `/api/notifications/subscribe` | POST | Session/user |
| `/api/payments/[id]/receipt` | GET, POST | Session/user |
| `/api/payments/[id]/receipt` | OPTIONS | Public/user or IP |
| `/api/payments/[id]` | POST | Session/user |
| `/api/payments/[id]` | OPTIONS | Public/user or IP |
| `/api/students/[id]/batch` | PATCH | Session/user |
| `/api/students/[id]/ledger` | GET | Session/user |
| `/api/students/[id]/payments` | GET, POST | Session/user |
| `/api/students/[id]/plan/installments/[installmentId]` | PATCH | Session/user |
| `/api/students/[id]/plan/installments` | POST | Session/user |
| `/api/students/[id]/plan` | GET, POST, PATCH | Session/user |
| `/api/students/[id]` | GET, PATCH, DELETE | Session/user |
| `/api/students/photo` | POST | Session/user |
| `/api/students` | GET, POST | Session/user |
| `/api/students/stats` | GET | Session/user |
| `/api/telephony/audit` | POST | Public/user or IP |
| `/api/telephony/gsm-callback` | POST | Public/user or IP |
| `/api/telephony/presign` | GET | Public/user or IP |
| `/api/telephony/upload` | POST | Public/user or IP |
| `/api/test/questions` | GET | Session/user |
| `/api/test-db` | GET | Session/user |
| `/api/test-email` | GET | Session/user |
| `/api/users/avatar` | POST | Session/user |
| `/api/users/presence` | GET, PATCH | Session/user |
| `/api/users/status` | PATCH, GET | Session/user |
