-- Issued reports are records handed to clients: only the office owner may delete them.
-- Deleting a study cascades to its reports, so an engineer may delete a study only
-- while it has no issued reports.

drop policy projects_all on public.projects;

create policy projects_read on public.projects for select to authenticated
  using (org_id = public.current_org());
create policy projects_insert on public.projects for insert to authenticated
  with check (org_id = public.current_org());
create policy projects_update on public.projects for update to authenticated
  using (org_id = public.current_org())
  with check (org_id = public.current_org());
create policy projects_delete on public.projects for delete to authenticated
  using (org_id = public.current_org()
         and (public.is_owner()
              or not exists (select 1 from public.reports r where r.project_id = projects.id)));
