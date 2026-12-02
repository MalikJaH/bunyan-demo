-- Invitations for people who already have an account. The sign-up trigger only
-- handles brand-new users, so an existing user (or an engineer who was removed
-- and invited again) accepts explicitly from the app.

-- The caller's open invitation, if any (callers can't read invitations directly).
create function public.my_invitation() returns table (invitation_id uuid, org_id uuid, org_name text)
language sql stable security definer set search_path = public as $$
  select i.id, o.id, o.name
    from public.invitations i
    join public.organizations o on o.id = i.org_id
   where i.accepted_at is null
     and i.email = (select lower(u.email) from auth.users u where u.id = auth.uid())
     and i.org_id is distinct from (select p.org_id from public.profiles p where p.id = auth.uid())
   order by i.created_at
   limit 1;
$$;

-- Join the inviting office as an engineer. An owner may only leave an office that
-- has no other members and no studies (that empty office is then deleted), so no
-- office data is ever orphaned or silently dropped.
create function public.accept_invitation() returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  my_email text;
  inv record;
  prof record;
begin
  if me is null then raise exception 'not signed in'; end if;
  select lower(email) into my_email from auth.users where id = me;
  select i.id, i.org_id into inv from public.invitations i
   where i.email = my_email and i.accepted_at is null
   order by i.created_at limit 1;
  if inv.id is null then raise exception 'no open invitation for this email'; end if;

  select * into prof from public.profiles where id = me;
  if found then
    if prof.org_id = inv.org_id then
      update public.invitations set accepted_at = now() where id = inv.id;
      return inv.org_id;
    end if;
    if prof.role = 'owner' then
      if exists (select 1 from public.profiles where org_id = prof.org_id and id <> me) then
        raise exception 'your office has other members';
      end if;
      if exists (select 1 from public.projects where org_id = prof.org_id) then
        raise exception 'your office has studies';
      end if;
      delete from public.profiles where id = me;
      delete from public.organizations where id = prof.org_id;
    else
      delete from public.profiles where id = me;
    end if;
  end if;

  insert into public.profiles (id, org_id, role, full_name, email, is_admin)
  values (me, inv.org_id, 'engineer', prof.full_name, my_email, coalesce(prof.is_admin, false));
  update public.invitations set accepted_at = now() where id = inv.id;
  return inv.org_id;
end $$;

revoke all on function public.my_invitation() from public;
revoke all on function public.accept_invitation() from public;
grant execute on function public.my_invitation() to authenticated;
grant execute on function public.accept_invitation() to authenticated;

-- Removing an engineer also clears their old invitation, so they can be invited again.
create or replace function public.remove_member(member uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  member_email text;
begin
  if not public.is_owner() then raise exception 'only owners can remove members'; end if;
  if member = auth.uid() then raise exception 'owners cannot remove themselves'; end if;
  delete from public.profiles where id = member and org_id = public.current_org() and role = 'engineer'
    returning email into member_email;
  if not found then raise exception 'member not found in this office'; end if;
  delete from public.invitations where org_id = public.current_org() and email = member_email;
end $$;
