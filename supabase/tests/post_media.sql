begin;
select plan(5);

insert into auth.users(id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('1b000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'post-media@example.test', '{}'::jsonb, '{"name":"Author"}'::jsonb, now(), now());

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"1b000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select lives_ok($$insert into storage.objects(bucket_id, name, metadata) values ('uploads', '1b000000-0000-4000-8000-000000000001/posts/2b000000-0000-4000-8000-000000000001.jpg', '{"size":2048,"mimetype":"image/jpeg"}')$$, 'authors can upload post media');
select lives_ok($$select public.create_post('3b000000-0000-4000-8000-000000000001', '', 'public', 'published', '[{"type":"image","path":"1b000000-0000-4000-8000-000000000001/posts/2b000000-0000-4000-8000-000000000001.jpg","mime_type":"image/jpeg","width":800,"height":600,"size_bytes":2048}]'::jsonb)$$, 'media-only posts publish');
select lives_ok($$select public.update_post('3b000000-0000-4000-8000-000000000001', 'edited', 'public', 'published', '[{"type":"image","path":"1b000000-0000-4000-8000-000000000001/posts/2b000000-0000-4000-8000-000000000001.jpg","mime_type":"image/jpeg","width":800,"height":600,"size_bytes":2048}]'::jsonb)$$, 'editing can retain media');
reset role;
select is((select count(*) from private.storage_cleanup where path = '1b000000-0000-4000-8000-000000000001/posts/2b000000-0000-4000-8000-000000000001.jpg'), 0::bigint, 'retained media is not queued for removal');
delete from public.posts where id = '3b000000-0000-4000-8000-000000000001';
select is((select count(*) from private.storage_cleanup where path = '1b000000-0000-4000-8000-000000000001/posts/2b000000-0000-4000-8000-000000000001.jpg'), 1::bigint, 'deleted post media is queued for removal');

select * from finish();
rollback;
