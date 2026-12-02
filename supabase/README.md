# Supabase setup

The app runs without a backend (local mode, data in the browser). To use accounts, shared rules and
office data, connect a Supabase project:

1. **Create a project** at supabase.com (region close to Palestine, e.g. Frankfurt).
2. **Run the SQL**, in order, in the SQL editor (or `supabase db push` with the CLI):
   - `migrations/20261202000001_init.sql` — tables, triggers, Row Level Security
   - `migrations/20261202000002_storage.sql` — private `dxf` and `logos` buckets
   - later migrations in filename order
   - `seed.sql` — Bethlehem + the placeholder zones (unverified)
3. **Auth → URL configuration**: set the Site URL to the deployed app and add it (and
   `http://localhost:5173/`) to Redirect URLs. Sign-in is by email magic link (PKCE).
4. **App env** (`app/.env.local`, or the hosting provider's env settings):
   ```
   VITE_SUPABASE_URL=https://<project>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon public key>
   ```
5. **Make the rules admin**: after that person signs in once, run
   ```sql
   update public.profiles set is_admin = true
   where id = (select id from auth.users where email = 'admin@example.com');
   ```
6. **Enter verified rules** on the Rules page (الاشتراطات): values, source document, article,
   verifying engineer and date. Studies are never shown as compliant on unverified rules.

## Security model
- Every office-owned table has `org_id`; RLS limits rows to `current_org()` of the caller.
  Triggers overwrite `org_id` on insert, so a client cannot write into another office.
- `zone_rules` are readable by every signed-in user; only `is_admin` users can change them.
  Each value change bumps `version`; open studies show what changed.
- Users cannot change their own `role`, `org_id` or `is_admin`.
- Reports are insert-only snapshots; only the owner may delete them. Engineers can delete a study only
  while it has no issued reports (deleting a study deletes its reports and its DXF files).
- Tests: `cd app && npm test` runs the migration in PGlite and checks these rules (`src/db/rls.test.ts`).
  The storage migration needs the real `storage` schema and is not covered by that test.

## Backups
Enable daily backups (Pro plan includes them; on Free, schedule `pg_dump` of the `public` schema).
