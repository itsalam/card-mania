-- pgTAP: deleting an account queues its uploaded photos for removal (ITS-101).

begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

-- The images bucket comes from config.toml, which `supabase start` creates locally but the
-- fresh database in the deploy workflow doesn't have. Create it here; the rollback removes it.
insert into storage.buckets (id, name, public)
values ('images', 'images', false)
on conflict (id) do nothing;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('10100000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-purge-d@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('10100000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-purge-e@test.local', '', now(), '{}', '{}', false, false, now(), now());

insert into storage.objects (bucket_id, name, owner_id, metadata) values
  ('images', 'user-uploads/10100000-0000-0000-0000-0000000000d1/item-1/a.jpg', '10100000-0000-0000-0000-0000000000d1', '{"size": 1}'),
  ('images', 'user-uploads/10100000-0000-0000-0000-0000000000d1/avatar/me.jpg', '10100000-0000-0000-0000-0000000000d1', '{"size": 1}'),
  ('images', 'user-uploads/10100000-0000-0000-0000-0000000000e1/item-2/b.jpg', '10100000-0000-0000-0000-0000000000e1', '{"size": 1}');

insert into public.image_cache (source_url, storage_path, status, mime)
values (null, 'user-uploads/10100000-0000-0000-0000-0000000000d1/item-1/a.jpg', 'READY', 'image/jpeg');

select is((select count(*)::int from public.user_upload_purges where user_id in ('10100000-0000-0000-0000-0000000000d1', '10100000-0000-0000-0000-0000000000e1')),
  0, 'nothing is queued while the accounts exist');

delete from auth.users where id = '10100000-0000-0000-0000-0000000000d1';

select ok(exists (select 1 from public.user_upload_purges where user_id = '10100000-0000-0000-0000-0000000000d1' and done_at is null),
  'deleting an account queues it');

select is(
  (select array_to_string(array(select unnest(paths) order by 1), ',') from public.pending_upload_purges() where user_id = '10100000-0000-0000-0000-0000000000d1'),
  'user-uploads/10100000-0000-0000-0000-0000000000d1/avatar/me.jpg,user-uploads/10100000-0000-0000-0000-0000000000d1/item-1/a.jpg',
  'the worker gets every file in their folder, avatar included, and nobody else''s'
);

select public.finish_upload_purge('10100000-0000-0000-0000-0000000000d1', 0, 'storage down');
select is(
  (select attempts || ':' || last_error from public.user_upload_purges where user_id = '10100000-0000-0000-0000-0000000000d1'),
  '1:storage down', 'a failed pass is counted, with its error'
);

-- Files still there (Storage hasn't removed them): not done yet.
select public.finish_upload_purge('10100000-0000-0000-0000-0000000000d1', 1, null);
select ok((select done_at is null from public.user_upload_purges where user_id = '10100000-0000-0000-0000-0000000000d1'),
  'not done while files remain');

-- What Storage's remove does to the rows.
delete from storage.objects where name like 'user-uploads/10100000-0000-0000-0000-0000000000d1/%';
select public.finish_upload_purge('10100000-0000-0000-0000-0000000000d1', 1, null);
select ok((select done_at is not null from public.user_upload_purges where user_id = '10100000-0000-0000-0000-0000000000d1'),
  'done once the folder is empty');
select is((select count(*)::int from public.image_cache where storage_path like 'user-uploads/10100000-0000-0000-0000-0000000000d1/%'),
  0, 'their image_cache rows go too');
select is((select count(*)::int from storage.objects where name like 'user-uploads/10100000-0000-0000-0000-0000000000e1/%'),
  1, 'other people''s files are untouched');

set local role authenticated;
select throws_ok($$ select * from public.pending_upload_purges() $$, '42501', null,
  'only the service role can run the purge');

select * from finish();
rollback;
