begin;
select plan(6);

insert into auth.users(id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('1c000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'avatar-a@example.test', '{}'::jsonb, '{"name":"A"}'::jsonb, now(), now()),
  ('1c000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'avatar-b@example.test', '{}'::jsonb, '{"name":"B"}'::jsonb, now(), now());

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"1c000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select lives_ok($$insert into storage.objects(bucket_id, name, metadata) values ('uploads', '1c000000-0000-4000-8000-000000000001/profiles/2c000000-0000-4000-8000-000000000001.jpg', '{"size":2048,"mimetype":"image/jpeg"}')$$, 'users can upload their own profile image');
select throws_ok($$insert into storage.objects(bucket_id, name, metadata) values ('uploads', '1c000000-0000-4000-8000-000000000002/profiles/2c000000-0000-4000-8000-000000000001.jpg', '{"size":2048,"mimetype":"image/jpeg"}')$$, '42501', null, 'users cannot upload to another profile folder');
select lives_ok($$update public.users set image = '1c000000-0000-4000-8000-000000000001/profiles/2c000000-0000-4000-8000-000000000001.jpg' where id = '1c000000-0000-4000-8000-000000000001'$$, 'users can save the uploaded image');
select set_config('request.jwt.claims', '{"sub":"1c000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*) from storage.objects where name = '1c000000-0000-4000-8000-000000000001/profiles/2c000000-0000-4000-8000-000000000001.jpg'), 1::bigint, 'another user can read the saved image');
reset role;
update storage.objects set created_at = now() - interval '25 hours' where name = '1c000000-0000-4000-8000-000000000001/profiles/2c000000-0000-4000-8000-000000000001.jpg';
select private.queue_orphan_profile_images();
select is((select count(*) from private.storage_cleanup where path = '1c000000-0000-4000-8000-000000000001/profiles/2c000000-0000-4000-8000-000000000001.jpg'), 0::bigint, 'saved images are not queued as orphans');
update public.users set image = null where id = '1c000000-0000-4000-8000-000000000001';
select is((select count(*) from private.storage_cleanup where path = '1c000000-0000-4000-8000-000000000001/profiles/2c000000-0000-4000-8000-000000000001.jpg'), 1::bigint, 'replaced images are queued for cleanup');

select * from finish();
rollback;
