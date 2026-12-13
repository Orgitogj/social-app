create policy uploads_profile_create on storage.objects for insert to authenticated with check (
  bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid())::text
  and name ~ '^[0-9a-f-]{36}/profiles/[0-9a-f-]{36}\.jpg$'
);

create function private.queue_orphan_profile_images() returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.storage_cleanup(path)
  select o.name from storage.objects o
  where o.bucket_id = 'uploads'
    and o.name ~ '^[0-9a-f-]{36}/profiles/[0-9a-f-]{36}\.jpg$'
    and o.created_at < now() - interval '24 hours'
    and not exists (select 1 from public.users u where u.image = o.name)
    and not exists (select 1 from private.storage_cleanup c where c.path = o.name)
  order by o.created_at limit 500
  on conflict do nothing;
end;
$$;

revoke execute on function private.queue_orphan_profile_images() from public, anon, authenticated;

select cron.schedule('linkup-profile-image-cleanup', '25 * * * *', $cron$select private.queue_orphan_profile_images();$cron$);
