# Bunyan MVP Build Plan (6 weeks, solo)

> **Status (final revision):** engineering work for weeks 1–6 is done; what remains is owner work (verified rules, hosting, pilot). See *Final review* at the end. Sections below are the original plan; changes are recorded in the progress log.

## Context
`index.html` is a working single-file prototype (Arabic/RTL) that proves the core idea: plot polygon → setbacks/coverage envelope → floors/GFA/apartments → compliance checks → feasibility → report. Everything is client-side, zoning values are placeholders, state lives in localStorage, and the "report" is copy-text only.

MVP goal: a web app that **engineering offices in Bethlehem** can use for real early-stage plot studies — with **verified, sourced Bethlehem zoning rules**, saved projects per office, and a **professional PDF report** they can hand to clients.

Decisions (from user): target = engineering offices; stack = web app + backend; ~6 weeks solo; coverage = Bethlehem only, verified.

## Stack
- **Frontend:** Vite + React + TypeScript, RTL-first, CSS variables carried over from the prototype (`:root` tokens, IBM Plex Sans Arabic / Readex Pro / Plex Mono).
- **Backend:** Supabase — Auth (email magic link), Postgres with Row Level Security, Storage (DXF uploads, logos). *Revised:* reports are stored as immutable JSON snapshots, not PDF files; the app also runs fully without a backend (local mode).
- **PDF:** ~~server-side render~~ *Revised (week 3 review):* the browser's print engine renders a dedicated A4 report page — exact Arabic shaping, no server. A headless Edge/Chrome script (`npm run pdf`) checks the output.
- **Errors:** *Revised:* provider-neutral `VITE_ERROR_ENDPOINT` instead of a Sentry account.
- **Hosting:** Vercel/Netlify for frontend; Supabase hosted.
- **Tests:** Vitest for the engine, data layer, reports and SQL security (migrations run in PGlite).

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

---

## Progress log & plan revisions

### Week 1 — done
Engine ported to `app/src/engine` (pure TS) with Vitest; matches prototype output on test plots.
Rules research track (sourced Bethlehem values) is **owner's task** and still open.

### Week 2 — done
React study screen at parity. Revisions vs. plan: non-convex setbacks are now **computed correctly**
(mitered per-edge offset, `engine/offset.ts`) instead of only flagged; corner plots handled with a
**manual front/side/rear override per edge** rather than new auto-detection rules.

### Week 3 — done
- Supabase schema + RLS + sign-up trigger (`supabase/migrations`), seed with placeholder zones, setup guide (`supabase/README.md`).
- RLS verified by running the real migration in PGlite (`app/src/db/rls.test.ts`): office isolation, forced `org_id`, admin-only rules with version bump, no self-promotion, anon denied.
- Data layer `app/src/data`: one `Repo` interface, **two backends** — Supabase (when env is set) and browser-local (dev/demo/offline pilot). Revision: the app is fully usable without a backend so piloting isn't blocked on hosting.
- Pages: sign-in (magic link), projects list (create/open/duplicate/delete/search), study (autosave with retry), rules admin (values + source + verifier, validation, versioning).
- Rule drift: a study remembers the rule version it was reviewed against and shows what changed when an admin updates the zone.

**Review findings (week 3):** analytics `user_id` was spoofable → fixed by policy + test. Open, moved forward:
- *Office teams*: every sign-up currently creates its own office; offices need to invite engineers → **added to week 5**.
- *Storage cleanup*: deleting a study leaves its DXF in storage → **added to week 6 hardening**.
- Storage policies aren't covered by automated tests (need the real storage schema) → verify on the hosted project.

**Plan revision for week 4:** the PDF is produced by the **browser's print engine from a dedicated A4 report page** (exact Arabic shaping, no server, works in both backends), instead of a server-side Playwright function. Reports are saved as immutable snapshots, so a past report re-renders identically even after rules change. A headless-browser script is used only to verify the PDF output in testing.

### Week 4 — done
- Report page (`#/p/<id>/report`): live **draft** (watermarked) → **issue** saves an immutable snapshot → **print / save PDF** via the browser. Past reports listed per study; each re-renders from its snapshot only.
- A4 report (`app/src/report`): office header (logo, engineer, licence, phone), reference no., overall status, key figures, plan + massing drawings, site/rules (with source, verifier, rule version), yield, feasibility, checklist, assumptions, disclaimer, signature/stamp block. Light "paper" palette even in dark mode; print CSS hides app chrome and avoids splitting tables.
- PDF verification script `npm run pdf -- <out.pdf>` renders through local Edge/Chrome (playwright-core, no browser download) and fails on page errors or failed requests. Output checked: correct Arabic shaping, 2 A4 pages for an L-shaped study.
- Plain-text summary (copy) for messaging apps.

**Review findings (week 4):** fixed — snapshot shared arrays with live state (now deep-copied, tested); local-mode cache could let two tabs overwrite each other (now re-reads storage each call); missing favicon 404s.

### Pair review — weeks 3–4
Fixed:
- **Rules couldn't be replaced**: only the 3 placeholder zones were editable, but Bethlehem's real zones will differ. Admins can now **add, rename and delete zones** (studies on a deleted zone are asked to pick another).
- Duplicated studies shared the stored DXF path → copies start without it.
Checked and OK: SQL `bump_rule_version()` and the app's `ruleValuesChanged()` watch the same fields; RLS still covers every table the app writes; reports render only from snapshots.
Carried forward: office teams/invites (week 5), DXF storage cleanup (week 6), storage-policy check on a hosted project (pilot).

### Week 5 — done
- **Settings page** (`#/settings`): office name, responsible engineer, licence no., phone and logo (≤ 300 KB) on every report; office **finance defaults** used by new studies (existing studies untouched). Owner-only editing.
- **Office teams** (migration `20261202000003_teams.sql`): owner invites engineers by email; their first sign-in joins the office instead of creating a new one; owner can revoke invites and remove engineers (`remove_member` RPC). RLS tests extended (invite isolation, join flow, no self-promotion, email can't be spoofed).
- **Parking / basement cost** added to feasibility (`parkingCostPerM2`; engineering + contingency apply to it). Studies saved before this keep parking uncosted so old numbers don't silently change.
- Validation: finance fields reject out-of-range values with an inline message; a plot whose edges cross is reported as an error and blocks "compliant".
- Empty/error states: session errors show the real message with retry and sign-out; correct Arabic number agreement in messages (`countAr`).
- Mobile: all pages checked at 375 px — no horizontal scroll.

**Review findings (week 5):** the rendered PDF showed negative amounts as "177,540-" inside Arabic text → `fmt` now adds a left-to-right mark before negatives (tested). Known limits, accepted for MVP: no ownership transfer (owner must be changed in SQL); corner-plot auto-detection treats edges opposite the streets as rear — engineers override per edge.

### Week 6 — done (engineering side)
- **Error handling:** React error boundary around every page (one broken page shows a recovery message instead of a blank app; resets on navigation; checked with a deliberately corrupted study). Global handlers + optional `VITE_ERROR_ENDPOINT` collector instead of a Sentry account — any endpoint works, only message/stack/route are sent, no study data.
- **Storage cleanup:** deleting a study (Supabase mode) also removes its DXF files.
- **Arabic help page** (`#/help`, in the nav): steps of a study, compliance states, rules and sources, current limits, data/privacy.
- **Deploy docs** (`app/README.md`): env vars, Vercel/Netlify settings (static build, hash routing → no rewrites), Supabase auth URLs, analytics query for the pilot. Production build checked (`npm run build`, 106 KB gzipped JS).
- **Pilot protocol** (`PILOT.md`): rules verification before the pilot, open rule questions (corner plots, projections, basements, parking, road widening), per-plot comparison table, tolerance (±2 % areas; counts and verdict exact), metrics and exit criteria.
- Analytics events were already in place since week 3 (`repo.track`).

**Plan revision:** Sentry replaced by a provider-neutral error endpoint (no account or extra bundle needed for the pilot; Sentry can sit behind the endpoint later). Onboarding offices, production deploy and turning on backups need the owner's accounts → listed under *Owner actions* below.

**Review findings (week 6):** fixed — an engineer could delete a study and, through the cascade, its **issued reports**, bypassing the owner-only rule → new migration `20261202000004_protect_reports.sql` (engineers can delete only studies without issued reports; owner can delete any) + RLS test; the app shows a clear message instead of failing silently. The test also caught an unqualified column in the first draft of that policy. The 4th nav tab was clipped at 375 px → tighter mobile tabs.

### Pair review — weeks 5–6
Fixed:
- **Invitations only worked for brand-new accounts.** An engineer who already had an account, or one removed and invited again, could never join (and re-inviting failed on the unique email constraint). Migration `20261202000005_accept_invitation.sql`: `my_invitation()` / `accept_invitation()` + the app shows a «انضمام» banner; an account with no office joins automatically. An owner can only move out of an office that is empty (no other members, no studies), so no data is dropped. `remove_member` now clears the old invitation. 3 RLS tests added.
- Replaced/removed logos left files in storage → old file is deleted (safe: issued reports embed the logo).
Checked and OK: report protection (week 6) and teams (week 5) together — engineers share studies but can't erase issued reports; error endpoint sends no study data or project ids; PDF still renders cleanly.
Not testable locally: the Supabase-only UI paths (join banner, DXF/logo cleanup) are covered at the SQL level only → check on the hosted project during the pilot.

## Final review
**Checks at the end:** 63 tests pass (engine 28, RLS/SQL 17, data 11, report, format, router); `tsc -b`, eslint and the production build are clean; the PDF renders with no page errors; the main flows were run in the browser (studies, autosave, rules add/edit/delete, drift banner, report draft → issue → print, settings, help, error boundary); every page was checked at 375 px.

**Plan vs. delivered**
| Plan item | Status |
|---|---|
| Engine ported + tests | ✅ plus correct non-convex setbacks and per-edge role override |
| Study screen parity | ✅ |
| Supabase schema, RLS, auth, projects, DXF storage | ✅ 5 migrations, tested in PGlite (storage policies: check on hosted project) |
| Admin rules page with sources / verification gate | ✅ add/rename/delete zones, versioning, drift warning |
| PDF report with sources, drawings, snapshot | ✅ browser print instead of server (revision) |
| Office settings, defaults, parking cost, validation, mobile | ✅ plus office teams and invitations |
| Analytics, error tracking, help page | ✅ error endpoint instead of Sentry (revision) |
| Verified Bethlehem rules | ⏳ owner — app blocks "compliant" until each rule has a source and a verifier |
| Production deploy, backups | ⏳ owner — steps in `app/README.md`, `supabase/README.md` |
| Pilot with 3–5 offices | ⏳ owner — protocol in `PILOT.md` |

**Owner actions, in order**
1. Collect Bethlehem zone values with document, article and date; get a second engineer to verify each (`PILOT.md` lists the open questions).
2. Create the Supabase project, run migrations 0001–0005 and `seed.sql`, set the auth URLs, make the rules admin, turn on backups (`supabase/README.md`).
3. Deploy the `app/` folder to Vercel or Netlify with the env vars; add the production URL to Supabase auth.
4. Enter the verified rules and delete the placeholder zones.
5. On the hosted project, check the Supabase-only paths that local tests can't cover: storage policies (one office can't read another's DXF/logo), DXF/logo cleanup, the invitation banner.
6. Run the pilot (`PILOT.md`) and log every mismatch.

**Known limits (accepted for MVP):** Bethlehem only; one building per plot; corner plots default the edge opposite a street to rear (engineer overrides); no ownership transfer (change in SQL); an owner whose office has studies can't join another office with the same email; financing/taxes not modelled; DWG must be exported to DXF.

**Suggested after the pilot:** fix the rule interpretations the pilot settles (corner plots first); report sharing link for clients; ownership transfer; second municipality only once Bethlehem results are within tolerance.
