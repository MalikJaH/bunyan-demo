/**
 * Runs the real Supabase migration in PGlite (in-memory Postgres) with a
 * stubbed `auth` schema, then checks the Row Level Security rules as two
 * different offices and an admin.
 */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../../../supabase');
// every migration except storage (needs Supabase's storage schema), in filename order
const migrations = ['20261202000001_init.sql', '20261202000003_teams.sql', '20261202000004_protect_reports.sql', '20261202000005_accept_invitation.sql']
  .map(f => readFileSync(resolve(root, 'migrations', f), 'utf8'));
const seed = readFileSync(resolve(root, 'seed.sql'), 'utf8');

const AUTH_STUB = `
  create role authenticated nologin;
  create role anon nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to authenticated;
`;

const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
const E = '00000000-0000-0000-0000-00000000000e'; // engineer invited into A's office
const ADMIN = '00000000-0000-0000-0000-0000000000ad';

let db: PGlite;

/** Run statements as a signed-in user (role authenticated + JWT sub). */
async function as<T = Record<string, unknown>>(user: string, sql: string, params: unknown[] = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user}', false); set role authenticated;`);
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec('reset role;');
  }
}

const projectSql = `insert into public.projects (org_id, name, municipality_id, polygon, street_edges, role_override, zone_code, finance)
  values ($1, $2, 'bethlehem', '[[0,0],[30,0],[30,25],[0,25]]', '[true,false,false,false]', '[null,null,null,null]', 'B', '{}') returning id, org_id`;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(AUTH_STUB);
  for (const m of migrations) await db.exec(m);
  await db.exec(seed);
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values
    ($1, 'a@office-a.test', '{"org_name":"مكتب أ"}'),
    ($2, 'b@office-b.test', '{}'),
    ($3, 'admin@bunyan.test', '{}')`, [A, B, ADMIN]);
  await db.query(`update public.profiles set is_admin = true where id = $1`, [ADMIN]);
}, 60_000);

afterAll(async () => { await db?.close(); });

const orgOf = async (u: string) => (await db.query<{ org_id: string }>('select org_id from public.profiles where id = $1', [u])).rows[0].org_id;

describe('sign-up trigger', () => {
  it('creates an office per new user and makes them owner', async () => {
    const rows = (await db.query<{ name: string; role: string }>(
      `select o.name, p.role from public.profiles p join public.organizations o on o.id = p.org_id where p.id in ($1, $2) order by p.id`, [A, B])).rows;
    expect(rows).toEqual([{ name: 'مكتب أ', role: 'owner' }, { name: 'b', role: 'owner' }]);
  });
});

describe('row level security', () => {
  it('keeps projects inside the office', async () => {
    const [p] = await as<{ id: string }>(A, projectSql, [await orgOf(A), 'A study']);
    expect(await as(A, 'select id from public.projects')).toHaveLength(1);
    expect(await as(B, 'select id from public.projects')).toHaveLength(0);
    // B cannot change or delete A's project
    expect(await as(B, `update public.projects set name = 'x' where id = $1 returning id`, [p.id])).toHaveLength(0);
    expect(await as(B, `delete from public.projects where id = $1 returning id`, [p.id])).toHaveLength(0);
  });

  it('forces new projects into the caller\'s office even if another org_id is sent', async () => {
    const [p] = await as<{ org_id: string }>(B, projectSql, [await orgOf(A), 'sneaky']);
    expect(p.org_id).toBe(await orgOf(B));
  });

  it('only allows reports on own projects', async () => {
    const [pa] = await as<{ id: string }>(A, 'select id from public.projects limit 1');
    await expect(as(B, `insert into public.reports (project_id, org_id, snapshot) values ($1, $2, '{}')`, [pa.id, await orgOf(B)]))
      .rejects.toThrow(/row-level security/);
    const ok = await as(A, `insert into public.reports (project_id, org_id, snapshot) values ($1, $2, '{}') returning id`, [pa.id, await orgOf(A)]);
    expect(ok).toHaveLength(1);
    expect(await as(B, 'select id from public.reports')).toHaveLength(0);
  });

  it('lets offices read only their own organization and members', async () => {
    expect(await as(A, 'select id from public.organizations')).toHaveLength(1);
    expect(await as(A, 'select id from public.profiles')).toHaveLength(1);
  });

  it('blocks self-promotion to admin or another office', async () => {
    await expect(as(A, 'update public.profiles set is_admin = true where id = auth.uid()')).rejects.toThrow(/only full_name/);
    await expect(as(A, 'update public.profiles set org_id = $1 where id = auth.uid()', [await orgOf(B)])).rejects.toThrow();
    expect(await as(A, `update public.profiles set full_name = 'م. أحمد' where id = auth.uid() returning id`)).toHaveLength(1);
  });

  it('lets everyone read zoning rules but only admins change them, bumping the version', async () => {
    expect(await as(B, `select zone_code from public.zone_rules order by zone_code`)).toEqual([{ zone_code: 'A' }, { zone_code: 'B' }, { zone_code: 'C' }]);
    expect(await as(B, `update public.zone_rules set coverage_pct = 90 where zone_code = 'B' returning id`)).toHaveLength(0);
    const [r] = await as<{ version: number }>(ADMIN,
      `update public.zone_rules set coverage_pct = 42, source_doc = 'test doc', verified_by = 'Eng. X' where zone_code = 'B' returning version`);
    expect(r.version).toBe(2);
    // a no-op update does not bump
    const [r2] = await as<{ version: number }>(ADMIN, `update public.zone_rules set name_ar = name_ar where zone_code = 'B' returning version`);
    expect(r2.version).toBe(2);
  });

  it('lets owners edit their office profile', async () => {
    const rows = await as(A, `update public.organizations set engineer_name = 'م. أ' where id = public.current_org() returning id`);
    expect(rows).toHaveLength(1);
  });

  it('scopes analytics events to the office', async () => {
    await as(A, `insert into public.events (org_id, name) values ($1, 'study_created')`, [await orgOf(B)]);
    expect(await as(A, 'select name from public.events')).toEqual([{ name: 'study_created' }]);
    expect(await as(B, 'select name from public.events')).toHaveLength(0);
    await expect(as(A, `insert into public.events (org_id, user_id, name) values ($1, $2, 'spoof')`, [await orgOf(A), B]))
      .rejects.toThrow(/row-level security/);
  });

  it('denies everything to anonymous callers', async () => {
    await db.exec(`select set_config('request.jwt.claim.sub', '', false); set role anon;`);
    await expect(db.query('select * from public.projects')).rejects.toThrow(/permission denied/);
    await db.exec('reset role;');
  });
});

describe('office teams', () => {
  it('lets owners invite; the invitee joins that office on first sign-in', async () => {
    await as(A, `insert into public.invitations (org_id, email) values ($1, 'eng@office-a.test')`, [await orgOf(A)]);
    // B cannot see A's invitations
    expect(await as(B, 'select id from public.invitations')).toHaveLength(0);
    await db.query(`insert into auth.users (id, email) values ($1, 'Eng@Office-A.test')`, [E]);
    expect(await orgOf(E)).toBe(await orgOf(A));
    const [p] = (await db.query<{ role: string; email: string }>('select role, email from public.profiles where id = $1', [E])).rows;
    expect(p).toEqual({ role: 'engineer', email: 'eng@office-a.test' });
    const [inv] = await as<{ accepted_at: string | null }>(A, 'select accepted_at from public.invitations');
    expect(inv.accepted_at).not.toBeNull();
  });

  it('shares office projects with the engineer but keeps owner-only actions', async () => {
    expect((await as(E, 'select id from public.projects')).length).toBe((await as(A, 'select id from public.projects')).length);
    await expect(as(E, `insert into public.invitations (org_id, email) values ($1, 'x@y.test')`, [await orgOf(A)])).rejects.toThrow(/row-level security/);
    expect(await as(E, `update public.organizations set name = 'x' returning id`)).toHaveLength(0);
    await expect(as(E, 'select public.remove_member($1)', [A])).rejects.toThrow(/only owners/);
  });

  it('rejects malformed invitation emails', async () => {
    await expect(as(A, `insert into public.invitations (org_id, email) values ($1, 'NoAt')`, [await orgOf(A)])).rejects.toThrow();
  });

  it('lets an engineer delete a study only while it has no issued reports', async () => {
    const org = await orgOf(A);
    const [draft] = await as<{ id: string }>(E, projectSql, [org, 'draft only']);
    const [issued] = await as<{ id: string }>(E, projectSql, [org, 'has report']);
    await as(E, `insert into public.reports (project_id, org_id, snapshot) values ($1, $2, '{}')`, [issued.id, org]);
    expect(await as(E, 'delete from public.projects where id = $1 returning id', [draft.id])).toHaveLength(1);
    expect(await as(E, 'delete from public.projects where id = $1 returning id', [issued.id])).toHaveLength(0);
    expect(await as(E, 'delete from public.reports where project_id = $1 returning id', [issued.id])).toHaveLength(0);
    expect(await as(A, 'delete from public.projects where id = $1 returning id', [issued.id])).toHaveLength(1);
  });

  it('lets the owner remove an engineer, who then loses access', async () => {
    await expect(as(B, 'select public.remove_member($1)', [E])).rejects.toThrow(/not found/);
    await expect(as(A, 'select public.remove_member($1)', [A])).rejects.toThrow(/themselves/);
    await as(A, 'select public.remove_member($1)', [E]);
    expect(await as(E, 'select id from public.projects')).toHaveLength(0);
    expect(await as(A, 'select id from public.profiles')).toHaveLength(1);
  });

  it('lets a removed engineer be invited again and accept from the app', async () => {
    expect(await as(E, 'select * from public.my_invitation()')).toHaveLength(0);
    await expect(as(E, 'select public.accept_invitation()')).rejects.toThrow(/no open invitation/);
    await as(A, `insert into public.invitations (org_id, email) values ($1, 'eng@office-a.test')`, [await orgOf(A)]);
    const [mine] = await as<{ org_name: string }>(E, 'select org_name from public.my_invitation()');
    expect(mine.org_name).toBe('مكتب أ');
    await as(E, 'select public.accept_invitation()');
    expect(await orgOf(E)).toBe(await orgOf(A));
    expect(await as(E, 'select * from public.my_invitation()')).toHaveLength(0);
  });

  it('moves an existing owner of an empty office, but never one with studies', async () => {
    const C = '00000000-0000-0000-0000-00000000000c';
    await db.query(`insert into auth.users (id, email) values ($1, 'c@solo.test')`, [C]);
    const oldOrg = await orgOf(C);
    await as(A, `insert into public.invitations (org_id, email) values ($1, 'c@solo.test'), ($1, 'b@office-b.test')`, [await orgOf(A)]);
    await as(C, 'select public.accept_invitation()');
    expect(await orgOf(C)).toBe(await orgOf(A));
    expect((await db.query('select id from public.organizations where id = $1', [oldOrg])).rows).toHaveLength(0);
    // B's office has a study → B must not lose it by accepting
    await as(B, projectSql, [await orgOf(B), 'B study']);
    await expect(as(B, 'select public.accept_invitation()')).rejects.toThrow(/has studies/);
    expect((await as<{ role: string }>(B, 'select role from public.profiles where id = $1', [B]))[0].role).toBe('owner');
  });
});
