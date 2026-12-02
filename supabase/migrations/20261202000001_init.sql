-- Bunyan MVP schema: offices, users, zoning rules, projects, reports, events.
-- Every office-owned row carries org_id; Row Level Security limits access to
-- the caller's office. Zoning rules are shared and editable by admins only.


-- ---------------------------------------------------------------- tables

create table public.organizations (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  logo_path        text,
  engineer_name    text,
  engineer_license text,
  phone            text,
  -- default feasibility assumptions for new studies (Finance shape, see app/src/engine/model.ts)
  finance_defaults jsonb,
  created_at       timestamptz not null default now()
);

create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  org_id     uuid not null references public.organizations (id) on delete cascade,
  role       text not null default 'engineer' check (role in ('owner', 'engineer')),
  full_name  text,
  -- platform admin: may edit the shared zoning rules
  is_admin   boolean not null default false,
  created_at timestamptz not null default now()
);
create index profiles_org_idx on public.profiles (org_id);

create table public.municipalities (
  id      text primary key,
  name_ar text not null,
  active  boolean not null default false
);

create table public.zone_rules (
  id               uuid primary key default gen_random_uuid(),
  municipality_id  text not null references public.municipalities (id),
  zone_code        text not null,
  name_ar          text not null,
  min_area         numeric not null check (min_area >= 0),
  coverage_pct     numeric not null check (coverage_pct > 0 and coverage_pct <= 100),
  max_floors       integer not null check (max_floors >= 1),
  setback_front    numeric not null check (setback_front >= 0),
  setback_side     numeric not null check (setback_side >= 0),
  setback_rear     numeric not null check (setback_rear >= 0),
  parking_per_unit numeric not null check (parking_per_unit >= 0),
  -- provenance: a rule is "verified" only with source_doc and verified_by
  source_doc       text,
  article          text,
  effective_date   date,
  verified_by      text,
  verified_at      date,
  version          integer not null default 1,
  updated_at       timestamptz not null default now(),
  unique (municipality_id, zone_code)
);

create table public.projects (
  id                 uuid primary key default gen_random_uuid(),
  org_id             uuid not null references public.organizations (id) on delete cascade,
  name               text not null default 'دراسة جديدة',
  municipality_id    text not null references public.municipalities (id),
  basin              text not null default '',
  parcel             text not null default '',
  -- [[x,y], ...] metres
  polygon            jsonb not null,
  street_edges       jsonb not null,
  role_override      jsonb not null,
  zone_code          text not null,
  -- the rule values the study was last computed with (see rule version drift in the app)
  zone_rule_snapshot jsonb,
  floors             integer not null default 4,
  apt_size           numeric not null default 125,
  finance            jsonb not null,
  extras             jsonb not null default '{}'::jsonb,
  dxf_path           text,
  created_by         uuid default auth.uid() references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index projects_org_idx on public.projects (org_id, updated_at desc);

-- Reports are immutable snapshots: inputs + rule + results at export time.
create table public.reports (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  org_id     uuid not null references public.organizations (id) on delete cascade,
  snapshot   jsonb not null,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index reports_project_idx on public.reports (project_id, created_at desc);

-- Minimal product analytics (studies created, reports exported, ...).
create table public.events (
  id         bigint generated always as identity primary key,
  org_id     uuid not null references public.organizations (id) on delete cascade,
  user_id    uuid default auth.uid(),
  name       text not null,
  props      jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- helpers

create function public.current_org() returns uuid
language sql stable security definer set search_path = public as $$
  select org_id from public.profiles where id = auth.uid()
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

create function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'owner' from public.profiles where id = auth.uid()), false)
$$;

create function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger projects_touch before update on public.projects
  for each row execute function public.touch_updated_at();

-- Any change to a rule's values bumps its version so studies can detect drift.
create function public.bump_rule_version() returns trigger language plpgsql as $$
begin
  if (new.min_area, new.coverage_pct, new.max_floors, new.setback_front, new.setback_side,
      new.setback_rear, new.parking_per_unit, new.source_doc, new.article, new.verified_by)
     is distinct from
     (old.min_area, old.coverage_pct, old.max_floors, old.setback_front, old.setback_side,
      old.setback_rear, old.parking_per_unit, old.source_doc, old.article, old.verified_by) then
    new.version = old.version + 1;
  end if;
  new.updated_at = now();
  return new;
end $$;

create trigger zone_rules_version before update on public.zone_rules
  for each row execute function public.bump_rule_version();

-- Projects and reports must stay in the caller's office.
create function public.force_org() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    new.org_id = public.current_org();
  end if;
  return new;
end $$;

create trigger projects_force_org before insert or update on public.projects
  for each row execute function public.force_org();
create trigger reports_force_org before insert on public.reports
  for each row execute function public.force_org();
create trigger events_force_org before insert on public.events
  for each row execute function public.force_org();

-- First sign-in: create an office (name from sign-up metadata) and make the user its owner.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  new_org uuid;
begin
  insert into public.organizations (name)
  values (coalesce(nullif(new.raw_user_meta_data ->> 'org_name', ''), split_part(new.email, '@', 1)))
  returning id into new_org;
  insert into public.profiles (id, org_id, role, full_name)
  values (new.id, new_org, 'owner', new.raw_user_meta_data ->> 'full_name');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- RLS

alter table public.organizations  enable row level security;
alter table public.profiles       enable row level security;
alter table public.municipalities enable row level security;
alter table public.zone_rules     enable row level security;
alter table public.projects       enable row level security;
alter table public.reports        enable row level security;
alter table public.events         enable row level security;

create policy org_read on public.organizations for select to authenticated
  using (id = public.current_org());
create policy org_update on public.organizations for update to authenticated
  using (id = public.current_org() and public.is_owner())
  with check (id = public.current_org());

create policy profile_read on public.profiles for select to authenticated
  using (org_id = public.current_org());
-- users may edit their own name only; role/org/admin changes go through the service role
create policy profile_update_self on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and org_id = public.current_org());

create policy muni_read on public.municipalities for select to authenticated using (true);

create policy rules_read on public.zone_rules for select to authenticated using (true);
create policy rules_admin_insert on public.zone_rules for insert to authenticated with check (public.is_admin());
create policy rules_admin_update on public.zone_rules for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy rules_admin_delete on public.zone_rules for delete to authenticated using (public.is_admin());

create policy projects_all on public.projects for all to authenticated
  using (org_id = public.current_org())
  with check (org_id = public.current_org());

create policy reports_read on public.reports for select to authenticated
  using (org_id = public.current_org());
create policy reports_insert on public.reports for insert to authenticated
  with check (org_id = public.current_org()
              and exists (select 1 from public.projects p where p.id = project_id and p.org_id = public.current_org()));
create policy reports_delete on public.reports for delete to authenticated
  using (org_id = public.current_org() and public.is_owner());

create policy events_insert on public.events for insert to authenticated
  with check (org_id = public.current_org() and user_id = auth.uid());
create policy events_read on public.events for select to authenticated
  using (org_id = public.current_org() and public.is_owner());

-- profiles: protect role/org/is_admin from self-service edits
create function public.guard_profile() returns trigger language plpgsql as $$
begin
  if current_user = 'authenticated' and
     (new.role, new.org_id, new.is_admin) is distinct from (old.role, old.org_id, old.is_admin) then
    raise exception 'only full_name can be changed';
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile();

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
