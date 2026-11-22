-- Custom event images (Host Event → "Upload custom image").
-- Files live at event-icons/<event id>/<file>; only that event's owner can
-- write them, anyone can read them — same rules as game-icons.
insert into storage.buckets (id, name, public)
values ('event-icons', 'event-icons', true)
on conflict (id) do nothing;

drop policy if exists event_icons_public_read on storage.objects;
create policy event_icons_public_read on storage.objects
  for select to public using (bucket_id = 'event-icons');

drop policy if exists event_icons_insert_owner on storage.objects;
create policy event_icons_insert_owner on storage.objects
  for insert to authenticated with check (
    bucket_id = 'event-icons' and exists (
      select 1 from public.events e
      where e.id::text = (storage.foldername(objects.name))[1]
        and e.event_owner_id = auth.uid()));

drop policy if exists event_icons_update_owner on storage.objects;
create policy event_icons_update_owner on storage.objects
  for update to authenticated using (
    bucket_id = 'event-icons' and exists (
      select 1 from public.events e
      where e.id::text = (storage.foldername(objects.name))[1]
        and e.event_owner_id = auth.uid()));

drop policy if exists event_icons_delete_owner on storage.objects;
create policy event_icons_delete_owner on storage.objects
  for delete to authenticated using (
    bucket_id = 'event-icons' and exists (
      select 1 from public.events e
      where e.id::text = (storage.foldername(objects.name))[1]
        and e.event_owner_id = auth.uid()));
