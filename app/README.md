# Bunyan app

Plot feasibility studies for engineering offices in Bethlehem (Arabic, RTL). Vite + React + TypeScript;
optional Supabase backend.

## Run locally
```
npm install
npm run dev          # http://localhost:5173
```
With no env vars the app runs in **local mode**: one user, data kept in this browser's storage,
placeholder (unverified) zoning rules. Good for demos and offline pilots.

To use accounts, office teams and shared rules, follow [`../supabase/README.md`](../supabase/README.md)
and copy `.env.example` to `.env.local`.

| Variable | Needed for |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Supabase mode (both, or neither) |
| `VITE_ERROR_ENDPOINT` | Optional. Uncaught errors are POSTed here as JSON (no study data). |

## Checks
```
npm test             # engine, data layer, report, RLS (migrations run in PGlite)
npm run typecheck
npm run lint
npm run pdf -- out.pdf   # renders a sample report to PDF with the local Edge/Chrome
```

## Deploy
The build is a static site (`npm run build` → `dist/`). Routing uses the URL hash, so no rewrite
rules are needed.

- **Vercel**: import the repo, root directory `app`, framework Vite. Add the env vars above.
- **Netlify**: base directory `app`, build command `npm run build`, publish directory `app/dist`.
  Add the env vars above.

After the first deploy, add the production URL to Supabase **Auth → URL configuration**
(Site URL and Redirect URLs), otherwise magic links will point at localhost.

Env vars are read at build time: changing them needs a redeploy.

## Layout
```
src/engine    pure calculation engine (geometry, setbacks, model, checks, DXF) — no DOM
src/data      Repo interface + local and Supabase backends
src/pages     projects, study, report, rules, settings, help, sign-in
src/report    immutable report snapshots and the A4 report document
src/db        RLS tests for the SQL migrations
scripts       PDF render check
```

## Analytics
`repo.track()` records `study_created`, `study_duplicated`, `dxf_imported`, `report_exported` and
`rule_updated` into `public.events` (Supabase mode). Example pilot query:
```sql
select o.name, e.name, count(*) from events e join organizations o on o.id = e.org_id
group by 1, 2 order by 1, 2;
```
