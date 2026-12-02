-- Office teams: owners invite engineers by email. When an invited address signs
-- in for the first time it joins that office instead of creating a new one.

alter table public.profiles add column email text;
update public.profiles p set email = u.email from auth.users u where u.id = p.id;

create table public.invitations (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations (id) on delete cascade,
  email       text not null check (email = lower(email) and email like '%@%'),
  invited_by  uuid default auth.uid() references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  accepted_at timestamptz,
  unique (org_id, email)
);

alter table public.invitations enable row level security;

create trigger invitations_force_org before insert on public.invitations
  for each row execute function public.force_org();

create policy inv_read on public.invitations for select to authenticated
  using (org_id = public.current_org() and public.is_owner());
create policy inv_insert on public.invitations for insert to authenticated
  with check (org_id = public.current_org() and public.is_owner());
create policy inv_delete on public.invitations for delete to authenticated
  using (org_id = public.current_org() and public.is_owner() and accepted_at is null);

grant select, insert, delete on public.invitations to authenticated;

-- Replace the sign-up handler: join an inviting office if there is an open invitation.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  target uuid;
  inv uuid;
begin
  select id, org_id into inv, target from public.invitations
   where email = lower(new.email) and accepted_at is null
   order by created_at limit 1;

  if target is not null then
    insert into public.profiles (id, org_id, role, full_name, email)
    values (new.id, target, 'engineer', new.raw_user_meta_data ->> 'full_name', lower(new.email));
    update public.invitations set accepted_at = now() where id = inv;
  else
    insert into public.organizations (name)
    values (coalesce(nullif(new.raw_user_meta_data ->> 'org_name', ''), split_part(new.email, '@', 1)))
    returning id into target;
    insert into public.profiles (id, org_id, role, full_name, email)
    values (new.id, target, 'owner', new.raw_user_meta_data ->> 'full_name', lower(new.email));
  end if;
  return new;
end $$;

-- Owners can remove an engineer from the office (not themselves). The removed
-- account keeps its login but no longer has access to any office data.
create function public.remove_member(member uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner() then raise exception 'only owners can remove members'; end if;
  if member = auth.uid() then raise exception 'owners cannot remove themselves'; end if;
  delete from public.profiles where id = member and org_id = public.current_org() and role = 'engineer';
  if not found then raise exception 'member not found in this office'; end if;
end $$;

revoke all on function public.remove_member(uuid) from public;
grant execute on function public.remove_member(uuid) to authenticated;

-- email is set by the trigger only
create or replace function public.guard_profile() returns trigger language plpgsql as $$
begin
  if current_user = 'authenticated' and
     (new.role, new.org_id, new.is_admin, new.email) is distinct from (old.role, old.org_id, old.is_admin, old.email) then
    raise exception 'only full_name can be changed';
  end if;
  return new;
end $$;
