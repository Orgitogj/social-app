create function private.retain_post_media() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.storage_cleanup where path = new.path or path = new.thumbnail_path;
  return new;
end;
$$;

create trigger retain_post_media after insert on public.post_media
for each row execute function private.retain_post_media();

create policy uploads_post_create on storage.objects for insert to authenticated with check (
  bucket_id = 'uploads' and (storage.foldername(name))[1] = (select auth.uid())::text
  and name ~ '^[0-9a-f-]{36}/posts/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|heic|heif|mp4|mov|webm)$'
);

create function private.queue_orphan_post_media() returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.storage_cleanup(path)
  select o.name from storage.objects o
  where o.bucket_id = 'uploads'
    and o.name ~ '^[0-9a-f-]{36}/posts/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|heic|heif|mp4|mov|webm)$'
    and o.created_at < now() - interval '24 hours'
    and not exists (select 1 from public.post_media m where m.path = o.name or m.thumbnail_path = o.name)
    and not exists (select 1 from private.storage_cleanup c where c.path = o.name)
  order by o.created_at limit 500
  on conflict do nothing;
end;
$$;

revoke execute on function private.queue_orphan_post_media() from public, anon, authenticated;

select cron.schedule('linkup-post-media-cleanup', '15 * * * *', $cron$select private.queue_orphan_post_media();$cron$);
