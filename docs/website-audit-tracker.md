# SkillYards Website Audit Tracker (Dec 2026)

> **Source:** `SkillYards_Deep_Website_Audit_Dec_2026_(1).pdf` (25 Dec 2026)
> **Scope:** Read-only codebase audit against `apps/website` (no code modified yet).
> **Purpose:** Separate **Pure Technical Fixes** (ready for dev) from **Marketing / Admissions / Leadership / Legal Sign-offs**, and track partial/existing fixes.

---

## Status Legend
- **Fixed** — Resolved in `apps/website` codebase (Phase 1).
- **Exists** — Confirmed present in `apps/website` codebase.
- **Partial** — Partially fixed or wired to Sanity CMS, but hardcoded fallbacks/copy or remaining pages still have the issue.
- **Needs Check** — Requires runtime browser/Lighthouse/Ahrefs/Sanity data check or team verification (not purely static code).

---

## 1. Accuracy & Trust Defects (`A01–A10`)

| ID | Audit Issue | Status | Codebase Evidence | Owner | Required Fix |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **A01** | Course fees/EMI & duration mismatch (6-month vs 9-month, ₹5k/₹5.5k) | **Partial** | `programInfo` Sanity schema wired into `ProgramCards.jsx`, `OnJobTrainingProgramCards.jsx`, `FSDProgramAtGlance`, `DGMProgramAtGlance`; `apps/website/src/data/courses.js` still holds `6-month`, `₹5k/month`, `₹5.5k/month`. | **Both** (Marketing sign-off on 9-month syllabus/fees -> Sanity CMS + `courses.js` sync) | Populate Sanity `programInfo` with approved fees/durations and sync `courses.js` fallback values. |
| **A02** | Paid tools / hidden fees contradiction | **Exists** | `apps/website/src/components/campaigns/Digital-Marketing/curriculum-pathway.jsx:372` mentions "paid tools"; `faqs.js` has tool/fee FAQs. | **Marketing / Admissions** | Confirm which tools are included free vs paid by student; align `curriculum-pathway.jsx` and FAQs. |
| **A03** | DBRAU BCA/BBA eligibility, seats ("35 seats"), & batch dates ("August 2026") | **Partial** | `apps/website/src/data/courses.js` still has `startDate: "2026-08"`, `"35 seats"`, `"Science stream, 12th pass eligible"`; Sanity `batch` schema exists. | **Admissions / Leadership** | Confirm real eligibility (all streams vs Science) & current batch dates/seat counts; update Sanity `batch` + `courses.js` fallback. |
| **A04** | Refund policy clarity & alignment | **Exists** | `apps/website/src/app/legal/refund-policy/page.jsx` exists with generic terms. | **Legal / Leadership** | Approve exact refund/cancellation window & fee deduction terms; update `refund-policy/page.jsx`. |
| **A05** | "Guaranteed placement" vs "placement assistance" contradiction | **Exists** | `apps/website/src/data/faqs.js:130-132` & `apps/website/src/app/landing/components/Faqaccordion.js:72` say **"No. Placement is not guaranteed."** Meanwhile `home-slides.json:5`, `branch/agra/page.js:16`, `AboutSection.jsx:49`, `ProgrammeShowcase.jsx:48`, `landingPageBBA/CTA.jsx:9`, `landingPageBBA/ComparisonTable.jsx:73`, `landingPageBBA/syllabusData.js:127,151`, `landingPageBCA/syllabusData.js:115,139`, `onJobDegreePage/OnJobComparisonTable.jsx:11,49`, and `curriculum-pathway.jsx:75,372` promise **"guaranteed placement"**. | **Marketing / Legal** (then Dev cleanup) | Leadership to approve standardized phrasing (e.g., "100% Placement Assistance" vs conditional guarantee); Dev to replace across all ~10 files. |
| **A06** | Unverified stats (`180+` partners, `1200+` placed, `#1`, `₹4.5 LPA` / `₹5.8 LPA`) | **Partial** | `PlacementOutcomes.jsx` wired to Sanity `placementOutcome`, but defaults still show `180+` & `1200+` (`PlacementOutcomes.jsx:39-40`, `TestimonialsHero.jsx:5`, `faqs.js:69`). `#1` in `home-slides.json:4`, `GoogleReviewsSection.jsx:211`, `campaigns/digital-marketing/page.jsx:11`. | **Marketing / Leadership** | Provide verified placement numbers & partner list (or remove unsubstantiated `#1` / inflated counts) and update Sanity `placementOutcome` + fallbacks. |
| **A07** | 10-minute skill test: 70% vs 80% & 20–25 vs 30 questions | **Fixed** | `test/result/page.jsx`, `CertificateSection.jsx`, `test.service.js`, `SkillTestSection.jsx` (`80%+`), and `faqs.js:401` (`30 multiple choice questions`) all synced. | **Tech** | Done in Phase 1. |
| **A08** | Campus facilities / recorded lectures claims | **Needs Check** | Claims across program pages/FAQs. | **Admissions / Ops** | Verify actual classroom/lab/LMS recording availability before updating copy. |
| **A09** | Google rating `4.9` & review count `212` vs `233+` | **Exists** | `apps/website/src/app/branch/agra/page.js:73-74` hardcodes `ratingValue: "4.9"`, `reviewCount: "212"`; `apps/website/src/lib/reviews/getGoogleReviews.js:4` hardcodes `rating: 4.9`. | **Both** (Team verifies live GBP count; Dev wires/updates) | Sync `branch/agra/page.js` & `getGoogleReviews.js` with live Google Business Profile rating/count. |
| **A10** | Missing Data Analytics course page | **Exists** | `find apps/website/src/app` confirms no `/data-analytics` or `/programs/data-analytics` route exists yet. | **Both** (Marketing provides syllabus/fees; Dev builds page) | Create Data Analytics course page once syllabus, fees, and batch details are approved. |

---

## 2. Technical & Crawlability Defects (`T01–T09`)

| ID | Audit Issue | Status | Codebase Evidence | Owner | Required Fix |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **T01** | `robots.txt` disallows `/_next/` (blocks CSS/JS rendering for Googlebot) | **Fixed** | `apps/website/src/app/robots.js` updated to allow `"/_next/static/"` and `"/_next/image"` and remove `"/_next/"` disallow. | **Tech** | Done in Phase 1. |
| **T02** | Legal canonicals point to redirecting aliases; `/landing` in sitemap | **Fixed** | `privacy-policy/page.jsx`, `refund-policy/page.jsx`, `terms-of-service/page.jsx` canonicals updated to `/legal/...`; `/landing` added to `EXCLUDED_PATHS` in `sitemap.ts`. | **Tech** | Done in Phase 1. |
| **T03** | Sitemap `lastModified` resets to `now` on all static routes | **Fixed** | `apps/website/src/app/sitemap.ts` now uses a stable `staticLastModified` timestamp for `staticUrls`. | **Tech** | Done in Phase 1. |
| **T04** | Core Web Vitals / JS bundle & LCP optimization | **Needs Check** | Needs Lighthouse / PSI verification on production URLs. | **Tech** | Run Lighthouse audit on key landing pages; optimize heavy client components/images. |
| **T05** | Broken/missing OG images or metadata inconsistencies | **Needs Check** | `resolveOgImage` fallbacks exist (e.g., `/images/opengraph/...`); verify files exist in `public/images/opengraph/`. | **Tech** | Audit `public/images/opengraph/` to ensure all fallback OG image paths resolve with HTTP 200. |
| **T06** | `/success-stories` is a "Coming Soon" placeholder in index & sitemap | **Fixed (Temp)** | Added `robots: { index: false, follow: true }` in `success-stories/page.jsx` and excluded `/success-stories` in `sitemap.ts` until real stories are ready. | **Both** | Re-enable indexing once Marketing supplies `C04` stories. |
| **T07** | Redirect chains / trailing slash / www canonicals | **Needs Check** | Verify in production curl / Search Console. | **Tech** | Audit `next.config.*` and Nginx redirects for any multi-hop chains. |
| **T08** | Missing or thin meta descriptions on dynamic/program subpages | **Needs Check** | Individual pages use `buildSEO(...)`; needs full crawl check. | **Tech** | Audit rendered `<title>` and `<meta name="description">` lengths across all 91 URLs. |
| **T09** | Internal broken links / anchor mismatches | **Needs Check** | Needs link crawler check across rendered pages & blog posts. | **Tech** | Run link check on production build and fix any 404 internal links. |

---

## 3. Structured Data / Schema Defects (`S01–S04`)

| ID | Audit Issue | Status | Codebase Evidence | Owner | Required Fix |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **S01** | `/faqs` renders raw HTML in answers & schema/UI mismatch | **Fixed** | `apps/website/src/components/faqspage/FAQsAccordion.jsx` now renders HTML answers safely in a styled `<div>` (`dangerouslySetInnerHTML`) instead of raw text inside `<p>`. | **Tech** | Done in Phase 1. |
| **S02** | `Course` schema hardcodes `educationalLevel: "Undergraduate"` | **Fixed** | `apps/website/src/lib/seo/schema/courseSchema.js` now derives `educationalLevel` (`"Undergraduate"` for BCA/BBA, `"Professional Certificate"` for OJT, or `course.educationalLevel`). | **Tech** | Done in Phase 1. |
| **S03** | `LocalBusiness` / `EducationalOrganization` schema reviewCount (`212`) stale | **Exists** | `apps/website/src/app/branch/agra/page.js:73-74` hardcodes `ratingValue: "4.9"`, `reviewCount: "212"`. | **Both** | Update with verified GBP review count (or fetch dynamically from `getGoogleReviews` / Sanity). |
| **S04** | Blog `Article` / `BreadcrumbList` schema completeness | **Needs Check** | Verify `blog/[slug]/page.jsx` JSON-LD output against Google Rich Results Test. | **Tech** | Validate blog & course pages in Rich Results Test after schema updates. |

---

## 4. Logging, 404s & Error Handling (`L01–L02`)

| ID | Audit Issue | Status | Codebase Evidence | Owner | Required Fix |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **L01** | Missing blog slug returns HTTP `200` ("Post not found") — Soft 404 | **Fixed** | `apps/website/src/app/blog/[slug]/page.jsx` now calls `notFound()` when `!post`. | **Tech** | Done in Phase 1. |
| **L02** | Other dynamic routes (`careers/[slug]`, `team/[slug]`, `feedback/[uuid]`) soft-404 check | **Needs Check** | Need to verify each dynamic `[slug]`/`[uuid]` route calls `notFound()` on missing records. | **Tech** | Audit `careers/[slug]`, `team/[slug]`, `feedback/[uuid]` and ensure proper 404 status. |

---

## 5. Content & Blog Quality (`C01–C04`)

| ID | Audit Issue | Status | Codebase Evidence | Owner | Required Fix |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **C01** | Blog articles need fact-checking / outdated tech/fee references | **Exists** | Sanity blog posts (62 articles). | **Marketing / Content** | Content team to audit top-traffic blog posts for outdated fees, batch dates, and AI/tech claims. |
| **C02** | Thin / overlapping SEO pages or cannibalization | **Needs Check** | Compare `/programs/*` vs `/...-in-agra` vs `/branch/agra` targeting. | **Marketing / SEO** | Confirm target keyword ownership per URL. |
| **C03** | Missing author bios / E-E-A-T signals on blog posts | **Needs Check** | `blog/[slug]/page.jsx` falls back to `"SkillYards Team"` when author is missing. | **Marketing / Content** | Assign real author profiles in Sanity for all published blog posts. |
| **C04** | No real student case studies on `/success-stories` | **Exists** | `apps/website/src/app/success-stories/page.jsx:45` is a Coming Soon page. | **Marketing / Placement** | Collect 5–10 verified student stories (name, role, company, project, quote) to replace Coming Soon. |

---

## 6. UX, Accessibility & Forms (`U01–U05`)

| ID | Audit Issue | Status | Codebase Evidence | Owner | Required Fix |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **U01** | Contact form missing URL query prefill (e.g., `?course=...`) & UX polish | **Fixed** | `apps/website/src/components/ContactForm.jsx` now wraps `ContactFormContent` in `<Suspense>` and prefills `message` from `?course=` or `?subject=`. | **Tech** | Done in Phase 1. |
| **U02** | Contrast / dark-mode readability issues | **Needs Check** | Requires visual/axe accessibility pass across light & dark themes. | **Tech** | Run axe/Lighthouse accessibility audit and fix contrast failures. |
| **U03** | Mobile responsiveness & sticky CTA overlap | **Needs Check** | `StickyCTABar.jsx` and mobile nav need viewport testing. | **Tech** | Test 375px–430px viewports on campaign and program pages. |
| **U04** | Support / Contact page navigation & hours clarity | **Exists** | `ContactPageInfoCard.jsx` shows email, phone, address, social links — no campus/support hours shown. | **Both** (Ops confirms hours; Dev adds to card) | Add verified campus & support hours to `ContactPageInfoCard.jsx` and `/support`. |
| **U05** | Test flow UX / mobile timer & navigation | **Needs Check** | `apps/website/src/app/test/quiz/page.jsx` | **Tech** | Verify mobile test UX and clear pass-threshold (`80%`) messaging before starting test. |

---

## 7. Privacy, Legal & Policy (`P01–P05`)

| ID | Audit Issue | Status | Codebase Evidence | Owner | Required Fix |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **P01** | Cookie consent / GTM / Clarity / Snapchat / OpenAI tracking disclosure | **Needs Check** | `privacy-policy/page.jsx` exists; verify it lists all active trackers (GTM, GA4, Clarity, Snapchat, OpenAI Ads). | **Legal / Marketing** | Update Privacy Policy disclosures to match active GTM/ad pixels. |
| **P02** | 10-minute test lead capture / privacy notice | **Exists** | Test collects user details for certificate delivery; verify consent notice on `/test/start`. | **Both** (Legal copy; Dev UI) | Add clear privacy/consent note on test registration form. |
| **P03** | Legal pages missing/stale "Last Updated" dates | **Needs Check** | `privacy-policy/page.jsx`, `refund-policy/page.jsx`, `terms-of-service/page.jsx`. | **Legal / Tech** | Confirm effective/updated dates with leadership and display consistently on all 3 legal pages. |
| **P04** | Terms of Service alignment with OJD/OJT enrollment agreements | **Needs Check** | `apps/website/src/app/legal/terms-of-service/page.jsx` | **Legal / Admissions** | Review ToS against actual student enrollment agreements. |
| **P05** | Campus visiting hours & support SLA missing on `/contact` & `/support` | **Exists** | `ContactPageInfoCard.jsx` has no opening hours; `/support` lacks SLA times. | **Admissions / Ops** | Provide official campus hours & response SLA; Dev to add to UI + `LocalBusiness` schema. |

---

## 8. Recommended Execution Order

### Phase 1: Pure Technical Fixes (Zero Marketing Approval Needed)
1. **`robots.js`** (`T01`): Unblock `/_next/static/` so Googlebot can render CSS/JS.
2. **`sitemap.ts`** (`T02`, `T03`, `T06`): Exclude `/landing` & `/success-stories`, and stop resetting `lastModified` to `new Date()` on static routes.
3. **Legal Canonicals** (`T02`): Fix `path` in `legal/privacy-policy/page.jsx`, `legal/refund-policy/page.jsx`, and `legal/terms-of-service/page.jsx` to `/legal/...`.
4. **Blog Soft 404** (`L01`): Call `notFound()` in `apps/website/src/app/blog/[slug]/page.jsx` when `!post` (and verify `careers/[slug]`, `team/[slug]`, `feedback/[uuid]`).
5. **Skill Test Copy Sync** (`A07`): Update `SkillTestSection.jsx` (`70%+` -> `80%+`) and `faqs.js:401` to match the live 80% backend rule.
6. **`Course` Schema** (`S02`): Parameterize `educationalLevel` in `apps/website/src/lib/seo/schema/courseSchema.js` instead of hardcoding `"Undergraduate"`.
7. **`/faqs` Rendering & Schema** (`S01`): Fix raw HTML rendering in `FAQsAccordion.jsx` and align `FAQPage` schema with visible FAQs.
8. **`/success-stories` Temporary `noindex`** (`T06`): Add `noindex` until real case studies are ready.
9. **`ContactForm.jsx` Prefill** (`U01`): Support `?course=` / `?subject=` query parameter prefill.

### Phase 2: Blocked on Marketing / Admissions / Legal Sign-Off
- **Placement wording (`A05`)**: Decide standardized phrasing ("100% Placement Assistance" vs conditional guarantee) across ~10 files.
- **Verified stats (`A06`, `S03`, `A09`)**: Confirm live hiring partner count, placed student count, avg/highest packages, `#1` claim removal/replacement, and live Google review count (`212` vs `233+`).
- **Course details (`A01`, `A02`, `A03`, `A10`)**: Confirm 9-month syllabus/fees, paid tools policy, DBRAU BCA/BBA stream eligibility & seat counts, and Data Analytics launch readiness.
- **Legal & Ops (`A04`, `P01–P05`, `C01–C04`)**: Approve refund policy terms, tracker disclosures, campus hours/SLA, and supply real student success stories.
