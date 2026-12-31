# DGM Team Action Checklist (Post-Audit)

> **Context:** All technical, legal, fee, duration, eligibility, and placement-wording code updates from [website-audit-tracker.md](file:///home/chakresh/Skillyards/docs/website-audit-tracker.md) are **complete** in `apps/website`, `apps/api`, `apps/admin`, and `apps/cms`.
> **Purpose:** Actionable tasks for the **Digital Marketing (DGM) Team** in Sanity CMS, content, and post-deploy SEO verification.

---

## 1. Sanity CMS Cleanup & Content Entry (`cms.skillyards.in`)

- [ ] **Student Testimonials (`studentTestimonial`)**
  - Add real student testimonials (Name, Role/Title, Feedback Quote, Rating `1–5`, Student Photo, Display Order) in Sanity Studio.
  - Currently `/testimonials` falls back to 5 static JSON items until `studentTestimonial` docs are published.

- [ ] **Program Fees & Batches (`programInfo` & `batch`)**
  - Check existing `programInfo` documents in Sanity: if any hold old values (`₹5k/month`, `₹5.5k/month`, `6 Months` for Full-Stack), **update or delete them** so they don't override the new values:
    - **Full-Stack OJT:** `9 Months (6 mo course + 3 mo internship)`, `Starting from ₹8,300/month`
    - **Digital Marketing OJT:** `6 Months (4 mo course + 2 mo internship)`, `Starting from ₹7,000/month`
  - Keep upcoming `batch` start dates and seat counts updated.

- [ ] **Placement Outcomes (`placementOutcome`)**
  - Check if any `placementOutcome` doc is published in Sanity with unverified stats (`180+`, `1200+`, `₹4.5 LPA`, `₹5.8 LPA`). Remove/update them to match approved copy.

---

## 2. Blog Audit & E-E-A-T (`C01`, `C03`)

- [ ] **Fact-Check Existing Blogs (`C01`)**
  - Review top-traffic Sanity blog posts (62 articles) for:
    - Outdated fees or old batch dates
    - Any `"Guaranteed Placement"` wording -> change to `"100% Placement Assistance"`
- [ ] **Assign Real Authors (`C03`)**
  - Ensure every published blog post has a real `author` profile linked in Sanity (avoiding `"SkillYards Team"` fallback).
- [ ] **Keyword Ownership Check (`C02`)**
  - Confirm primary keyword separation across `/programs/*`, `/...-in-agra`, and `/branch/agra` to avoid cannibalization.

---

## 3. Success Stories Page (`C04`, `T06`)

- [ ] Collect **5–10 verified student success stories** with:
  - Student Name & Photo
  - Program Completed (BCA / BBA / Full-Stack / DGM)
  - Current Role & Company
  - Short Quote + Project/Outcome Highlight
- *(Note: `/success-stories` is temporarily `noindex` and excluded from `sitemap.xml` until these stories are ready to publish.)*

---

## 4. DGM Course & Paid Tools Copy (`A02`, `A10`)

- [ ] **Paid Tools Policy (`A02`)**: Provide exact breakdown of which tools are **included free** during Digital Marketing training vs **paid by student** (e.g., live ad spend, custom domain/hosting, third-party subscriptions) so campaign/FAQ copy stays clear.
- [ ] **Data Analytics Launch (`A10` — Future)**: When ready to launch, share syllabus, duration, monthly fee, eligibility, and target date for the new course page.

---

## 5. Post-Deploy SEO Verification (`T04`, `T07–T09`, `S04`)

Once Dev deploys the latest build to `skillyards.in`:
- [ ] Resubmit `https://www.skillyards.in/sitemap.xml` in Google Search Console.
- [ ] Verify `/robots.txt` allows `/_next/static/` & `/_next/image` in GSC URL Inspection.
- [ ] Run Google Rich Results Test on `/faqs`, `/bca-training-program-in-agra`, `/full-stack-web-development-training-in-agra`, `/branch/agra`, and a blog post (`S04`).
- [ ] Run site crawl (Screaming Frog / Ahrefs) across all URLs for broken links, redirect chains, and meta title/description lengths (`T07–T09`).
