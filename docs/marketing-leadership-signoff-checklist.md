# Marketing, Admissions & Leadership Sign-Off Checklist (Website Audit)

> **Purpose:** Collect final approved copy, verified numbers, and policy decisions from Marketing, Admissions, Operations, and Leadership/Legal so the dev team can resolve all non-technical items from [website-audit-tracker.md](file:///home/chakresh/Skillyards/docs/website-audit-tracker.md).
> **Note:** Purely technical SEO/code fixes are handled separately by Dev.

---

## 1. Leadership & Legal Sign-Offs

### A. Placement Wording Standardization (`A05`)
Right now, the website contradicts itself:
- **Pages saying "No guarantee":**
  - `faqs.js` ("Is placement actually guaranteed?" -> *"No. Placement is not guaranteed. We provide placement assistance..."*)
  - `landing/components/Faqaccordion.js` (*"We do not promise guaranteed jobs..."*)
- **Pages/Components saying "Guaranteed placement":**
  - Home slides (`home-slides.json`), Agra branch meta description (`branch/agra/page.js`), About section, Programme Showcase, BBA/BCA pages & comparison tables, On-Job Degree comparison table, Digital Marketing campaign curriculum (`"100% Job Placement — Guaranteed"`).

**Decision needed:**
- [ ] **Option 1 (Recommended):** Standardize **all** pages to **"100% Placement Assistance"** / **"Dedicated Placement Support"** and remove `"Guaranteed Placement"` everywhere.
- [ ] **Option 2:** Keep conditional guarantee **only** if a written Placement Guarantee Policy exists (must publish exact eligibility/attendance/score rules).
- **Approved exact wording:** `________________________________________`

### B. Refund & Cancellation Policy (`A04`)
Current `/legal/refund-policy` uses generic text.
- **Decision needed:**
  - Exact refund window (e.g., within `X` days of enrollment / before batch start): `________`
  - Non-refundable registration/admission fee amount (if any): `________`
  - OJD (BCA/BBA university) vs OJT (6/9-month) refund differences: `________`
  - Processing timeline (e.g., `7–14` business days): `________`

### C. Privacy, Tracking & Test Consent (`P01–P04`)
- [ ] Confirm active trackers to list in `/legal/privacy-policy` (GTM, GA4, Microsoft Clarity, Snapchat Pixel, OpenAI Ads SDK).
- [ ] Approve short consent line for `/test/start` (10-minute skill test lead capture for certificate delivery).
- [ ] Confirm effective / "Last Updated" date for Privacy Policy, Refund Policy, and Terms of Service: `________`
- [ ] Confirm `/legal/terms-of-service` matches current offline/online enrollment agreements.

---

## 2. Marketing & Placement Team Sign-Offs

### A. Verified Placement Stats & Hiring Partners (`A06`)
Current hardcoded defaults on site: `180+ Hiring Partners`, `1200+ Students Placed`, `₹4.5 LPA` avg, `₹5.8 LPA` highest, and `"Agra's #1 IT Training Institute"` / `"#1 AI-Integrated"`.
- **Provide verified numbers (for Sanity CMS `placementOutcome` + site fallbacks):**
  - Actual verified Hiring Partners count: `________` (plus logos/names we are legally allowed to display)
  - Actual verified Students Placed count: `________`
  - Verified Average Package (LPA): `________`
  - Verified Highest Package (LPA): `________`
- **"#1 Institute" claim:**
  - [ ] Remove `"#1"` across home slides, Google Reviews badge, and Digital Marketing campaign (recommended unless backed by a cited third-party award/source).
  - [ ] Keep with citation (provide source/award): `________________________________________`

### B. Google Rating & Review Count (`A09`, `S03`)
Currently hardcoded in `branch/agra/page.js` as `ratingValue: "4.9"`, `reviewCount: "212"` (audit notes `233+` elsewhere).
- **Provide current live Google Business Profile numbers:**
  - Current Rating: `________`
  - Current Review Count: `________`

### C. Course Fees, EMI, Duration & Paid Tools (`A01`, `A02`, `A10`)
- **Full-Stack Web Development (OJT):**
  - Official Duration (`6 months` vs `9 months`): `________`
  - Total Fee & Monthly EMI (currently `₹5k/month` in fallback): `________`
  - Updated Syllabus (if 9-month): attach/link doc `________`
- **Digital Marketing (OJT):**
  - Official Duration (`6 months` vs `9 months`): `________`
  - Total Fee & Monthly EMI (currently `₹5.5k/month` in fallback): `________`
  - Paid Tools policy (`A02`): Which tools are **included free** vs **paid by student** (ad spend, domains, premium AI/SEO tools)? `________`
- **Data Analytics (`A10`):**
  - Is Data Analytics ready to launch on website? [ ] Yes  [ ] Not yet
  - If Yes, provide: Title, Duration, Fee/EMI, Syllabus, Target launch date: `________`

### D. Success Stories & Content Audit (`C01–C04`, `T06`)
- **Success Stories (`C04`):** `/success-stories` currently shows *"Coming Soon"*.
  - Supply **5–10 real student stories** (Name, Photo, Course, Role, Company, Package/Outcome, Short Quote) to replace placeholder.
- **Blog Fact-Check (`C01`, `C03`):**
  - Review top-traffic Sanity blog posts for outdated fees/batch dates.
  - Assign real author profiles/bios in Sanity (instead of `"SkillYards Team"` fallback).

---

## 3. Admissions & Operations Sign-Offs

### A. DBRAU BCA & BBA Eligibility, Seats & Batch Dates (`A03`)
Currently `courses.js` says `"Science stream, 12th pass eligible"`, `"35 seats"`, `"August 2026"`.
- **Provide current official details (for Sanity `batch` & `programInfo`):**
  - **BCA Eligibility** (e.g., 12th pass any stream vs Science/Maths required): `________`
  - **BBA Eligibility**: `________`
  - **Next Batch Start Dates** (BCA, BBA, Full-Stack, Digital Marketing): `________`
  - **Approved Seat Counts** per batch: `________`

### B. Campus Facilities & Recorded Lectures (`A08`)
- Confirm which facilities/features are actually provided so FAQs & program pages match reality:
  - Recorded lectures / LMS access available? [ ] Yes  [ ] Partial  [ ] No
  - Lab / Wi-Fi / hardware requirements (BYOD laptop vs institute PCs): `________`

### C. Campus Visiting Hours & Support SLA (`U04`, `P05`)
`/contact` and `/support` do not show opening hours or response SLAs.
- **Official Campus Visiting Hours** (Days & Timings): `________`
- **WhatsApp / Phone / Email Support Hours & Response SLA** (e.g., "Replies within 24 hours, Mon–Sat 10 AM – 7 PM"): `________`

---

## Quick Return Format
Once filled, dev team will:
1. Update Sanity CMS (`programInfo`, `placementOutcome`, `batch`, `faqs`) and sync code fallbacks.
2. Clean up contradictory placement/guarantee copy across all ~10 components.
3. Publish updated Legal pages, Contact hours, and Success Stories.
