-- Private buckets; objects are stored under "<org_id>/..." and only that office can touch them.
insert into storage.buckets (id, name, public) values ('dxf', 'dxf', false) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('logos', 'logos', false) on conflict (id) do nothing;

create policy "office files: read" on storage.objects for select to authenticated
  using (bucket_id in ('dxf', 'logos') and (storage.foldername(name))[1] = public.current_org()::text);
create policy "office files: insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('dxf', 'logos') and (storage.foldername(name))[1] = public.current_org()::text);
create policy "office files: update" on storage.objects for update to authenticated
  using (bucket_id in ('dxf', 'logos') and (storage.foldername(name))[1] = public.current_org()::text);
create policy "office files: delete" on storage.objects for delete to authenticated
  using (bucket_id in ('dxf', 'logos') and (storage.foldername(name))[1] = public.current_org()::text);
