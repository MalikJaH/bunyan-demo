# Bunyan MVP Build Plan (6 weeks, solo)

## Context
`index.html` is a working single-file prototype (Arabic/RTL) that proves the core idea: plot polygon → setbacks/coverage envelope → floors/GFA/apartments → compliance checks → feasibility → report. Everything is client-side, zoning values are placeholders, state lives in localStorage, and the "report" is copy-text only.

MVP goal: a web app that **engineering offices in Bethlehem** can use for real early-stage plot studies — with **verified, sourced Bethlehem zoning rules**, saved projects per office, and a **professional PDF report** they can hand to clients.

Decisions (from user): target = engineering offices; stack = web app + backend; ~6 weeks solo; coverage = Bethlehem only, verified.

## Stack
- **Frontend:** Vite + React + TypeScript, RTL-first, CSS variables carried over from the prototype (`:root` tokens, IBM Plex Sans Arabic / Readex Pro / Plex Mono).
- **Backend:** Supabase — Auth (email magic link), Postgres with Row Level Security, Storage (DXF uploads, generated PDFs).
- **PDF:** server-side render via a Supabase Edge Function or a small Node service using Playwright/`@react-pdf` — Arabic shaping must work (test early; Playwright HTML→PDF is the safest for Arabic).
- **Hosting:** Vercel/Netlify for frontend; Supabase hosted.
- **Tests:** Vitest for the engine.

## Architecture
```
src/
  engine/          # pure TS, no DOM — ported from index.html
    geometry.ts    # sArea, centroid, clip, isConvex, normalizeCCW  (index.html:302-310)
    model.ts       # model() envelope/coverage/floors/apts/parking/finance (index.html:313-351)
    checks.ts      # renderChecks logic → returns data, not HTML (index.html:456-472)
    dxf.ts         # parseDXF + unit detection (index.html:562-588)
    rules.ts       # ZoneRule type + lookup
  views/
    PlanView.tsx   # SVG plan, drag vertices, toggle street edges (index.html:354-410)
    IsoView.tsx    # isometric massing (index.html:413-439)
    Tiles, Checks, Finance, Report components
  pages/  Projects list · Study · Rules (admin) · Report
supabase/
  migrations/      # schema + RLS
  functions/pdf/   # PDF generation
```
Principle kept from prototype: **calculations are a deterministic rules engine; nothing claims compliance when data is missing or unsourced.**

## Data model
- `organizations` (engineering office), `profiles` (user → org, role: owner/engineer)
- `municipalities` (id, name_ar) — seed Bethlehem only
- `zone_rules` (municipality_id, zone_code, name_ar, min_area, coverage_pct, max_floors, setback_front/side/rear, parking_per_unit, **source_doc, article, effective_date, verified_by, verified_at**, version)
- `projects` (org_id, name, municipality_id, basin, parcel, polygon jsonb, street_edges jsonb, zone_rule_id, **zone_rule_version snapshot**, floors, apt_size, finance jsonb, created_by, timestamps)
- `reports` (project_id, pdf_path, inputs snapshot jsonb, created_at)
- RLS: projects/reports scoped to org; zone_rules readable by all signed-in users, writable only by admin.

## Week-by-week

**Week 1 — Rules research + engine port (parallel tracks)**
- Gather Bethlehem rules: Building & Planning Regulations (نظام الأبنية والتنظيم) + Bethlehem approved master plan zones; for each zone record source doc + article. Get 1–2 friendly engineers to confirm values. *This is the critical path — start day 1.*
- Scaffold Vite/React/TS, port `engine/` from `index.html` as pure functions, write Vitest cases (rectangle, irregular non-convex plot, envelope smaller than coverage, no-street, mm-unit DXF).

**Week 2 — Study screen parity**
- PlanView + IsoView as React components, inputs panel, tiles, checks, finance calculator — functional parity with prototype.
- Fix known prototype limits: non-convex setback (currently "conservative" half-plane clipping) — at minimum flag clearly; corner plots with two street frontages.

**Week 3 — Backend**
- Supabase project, migrations, RLS, auth (magic link), org on first sign-in.
- Projects list + save/load/duplicate; DXF upload stored in Storage.
- Seed verified Bethlehem `zone_rules`; admin-only Rules page (replaces editable localStorage table). Unsourced rules show "needs verification" and block "compliant" status.

**Week 4 — PDF report**
- Report template (A4, RTL): office name/logo, parcel info, rules applied **with sources**, plan + massing SVGs, area tiles, compliance list, feasibility, assumptions, disclaimer.
- Generate via edge function, store in Storage, list past reports per project; snapshot inputs so a report is reproducible even after rules change.

**Week 5 — Pro polish for engineers**
- Office settings: name, logo, engineer name/license no. on reports.
- Editable assumptions defaults per office (cost/m², sale price/m², efficiency, fees).
- Add parking area/basement cost to feasibility (currently excluded per prototype note).
- Input validation, empty/error states, mobile check, Arabic copy pass.

**Week 6 — Pilot + hardening**
- Onboard 3–5 Bethlehem engineering offices; run real plots side-by-side with their manual studies; fix discrepancies.
- Basic analytics (studies created, reports exported), error tracking (Sentry).
- Deploy production, backups on, short Arabic help page.

## Explicitly out of MVP
Other municipalities (keep "قريباً"), DWG import, GIS/parcel lookup by basin/parcel number, multiple buildings per plot, detailed unit layouts, financing/taxes modelling, payments/billing, AI features.

## Risks
- **Verified rules availability** — if official documents are hard to get, fall back to engineer-verified values with clear source + verifier on each rule.
- **Arabic PDF rendering** — spike in week 1/early week 4.
- **Non-convex/irregular plots** — common in Bethlehem; engine must be correct or explicitly warn.

## Verification
- `npm test` — engine unit tests match prototype outputs for the default plot (31.3×25 approx., zone B, 4 floors) and known edge cases.
- Manual E2E: sign up → create project → upload a real DXF → set street edges → choose zone → check tiles/compliance → export PDF → open PDF and confirm Arabic text, sources, drawings.
- RLS check: second org cannot read first org's projects.
- Pilot acceptance: results within agreed tolerance of engineers' manual studies on ≥5 real plots.
