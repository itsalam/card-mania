-- pgTAP: users can see (and so delete) only their own uploads in the images bucket (ITS-156).

begin;
create extension if not exists pgtap with schema extensions;

select plan(5);

-- The images bucket exists locally and on staging, where it was created outside migrations,
-- but not on the fresh database the deploy workflow tests against. Create it here; the
-- test's rollback removes it again.
insert into storage.buckets (id, name, public)
values ('images', 'images', false)
on conflict (id) do nothing;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('15600000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-uu-a@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('15600000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-uu-b@test.local', '', now(), '{}', '{}', false, false, now(), now());

insert into storage.objects (bucket_id, name, owner_id)
values
  ('images', 'user-uploads/15600000-0000-0000-0000-0000000000a1/avatar/a.jpg', '15600000-0000-0000-0000-0000000000a1'),
  ('images', 'user-uploads/15600000-0000-0000-0000-0000000000a1/item-1/p.jpg', '15600000-0000-0000-0000-0000000000a1'),
  ('images', 'user-uploads/15600000-0000-0000-0000-0000000000b1/avatar/b.jpg', '15600000-0000-0000-0000-0000000000b1');

create function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

select pg_temp.act_as('15600000-0000-0000-0000-0000000000a1');
select is(
  (select count(*) from storage.objects where name like 'user-uploads/15600000-0000-0000-0000-0000000000a1/%'),
  2::bigint, 'A sees its own uploads');
select is(
  (select count(*) from storage.objects where name like 'user-uploads/15600000-0000-0000-0000-0000000000b1/%'),
  0::bigint, 'A does not see B''s uploads');

delete from storage.objects where name like 'user-uploads/15600000-0000-0000-0000-0000000000b1/%';
delete from storage.objects where name = 'user-uploads/15600000-0000-0000-0000-0000000000a1/avatar/a.jpg';

select pg_temp.act_as('15600000-0000-0000-0000-0000000000b1');
select is(
  (select count(*) from storage.objects where name like 'user-uploads/15600000-0000-0000-0000-0000000000b1/%'),
  1::bigint, 'A could not delete B''s avatar');

select set_config('role', 'postgres', true);
select is(
  (select count(*) from storage.objects where name = 'user-uploads/15600000-0000-0000-0000-0000000000a1/avatar/a.jpg'),
  0::bigint, 'A deleted its own avatar');
select is(
  (select count(*) from storage.objects where name like 'user-uploads/15600000-0000-0000-0000-0000000000a1/item-1/%'),
  1::bigint, 'A''s other uploads are untouched');

select * from finish();
rollback;
