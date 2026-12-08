-- pgTAP: reviews after completed transactions (ITS-153).
--
-- Buyer B and seller S have one completed deal (T1) and one still pending (T2). Outsider O is
-- party to neither. Covers who can review and when, the double-blind reveal (both reviewed,
-- or 14 days after completion), and that hidden reviews stay out of profiles and ratings.

begin;
create extension if not exists pgtap with schema extensions;

select plan(22);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('15300000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-rev-b@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('15300000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-rev-s@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('15300000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-rev-o@test.local', '', now(), '{}', '{}', false, false, now(), now());

insert into public.offers (id, buyer_id, seller_id, status, total_amount)
values
  ('15300000-0000-0000-0000-0000000000e1', '15300000-0000-0000-0000-0000000000b1', '15300000-0000-0000-0000-0000000000a1', 'completed', 10.00),
  ('15300000-0000-0000-0000-0000000000e2', '15300000-0000-0000-0000-0000000000b1', '15300000-0000-0000-0000-0000000000a1', 'accepted', 12.00);

insert into public.transactions (id, offer_id, status, completed_at)
values
  ('15300000-0000-0000-0000-000000000091', '15300000-0000-0000-0000-0000000000e1', 'completed', now()),
  ('15300000-0000-0000-0000-000000000092', '15300000-0000-0000-0000-0000000000e2', 'pending', null);

create function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

create function pg_temp.as_postgres() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
end $$;

-- ── Who can review, and when ────────────────────────────────────────────────────────────────

select pg_temp.act_as('15300000-0000-0000-0000-0000000000c1');
select throws_ok(
  $$ select public.submit_transaction_review('15300000-0000-0000-0000-000000000091', 5, 'hi') $$,
  '42501', 'Only the buyer or seller can review this deal',
  'an outsider cannot review the deal'
);
select is(
  public.get_transaction_review_state('15300000-0000-0000-0000-000000000091'), null,
  'an outsider gets no review state'
);

select pg_temp.act_as('15300000-0000-0000-0000-0000000000b1');
select throws_ok(
  $$ select public.submit_transaction_review('15300000-0000-0000-0000-000000000092', 5) $$,
  '22023', 'You can review once the deal is complete',
  'a pending deal cannot be reviewed'
);
select throws_ok(
  $$ select public.submit_transaction_review('15300000-0000-0000-0000-000000000091', 6) $$,
  '22023', 'Rating must be 1 to 5 stars',
  'ratings outside 1–5 are rejected'
);
select throws_ok(
  format($$ select public.submit_transaction_review('15300000-0000-0000-0000-000000000091', 4, %L) $$, repeat('x', 501)),
  '22023', 'Keep the review to 500 characters',
  'comments over 500 characters are rejected'
);
select ok(
  (public.get_transaction_review_state('15300000-0000-0000-0000-000000000091') ->> 'can_review')::boolean,
  'the buyer can review a completed deal'
);

-- ── Buyer reviews first: hidden from the seller ─────────────────────────────────────────────

select lives_ok(
  $$ select public.submit_transaction_review('15300000-0000-0000-0000-000000000091', 5, '  Fast shipper, well packed.  ') $$,
  'the buyer reviews the seller'
);
select throws_ok(
  $$ select public.submit_transaction_review('15300000-0000-0000-0000-000000000091', 1) $$,
  '23505', 'You already reviewed this deal',
  'a second review from the same party is rejected'
);

select pg_temp.as_postgres();
select is(
  (select comment from public.transaction_reviews where reviewer_id = '15300000-0000-0000-0000-0000000000b1'),
  'Fast shipper, well packed.',
  'the comment is trimmed'
);
select is(
  (select count(*)::int from public.notifications
    where user_id = '15300000-0000-0000-0000-0000000000a1' and type = 'transaction_review'),
  1, 'the seller is notified that a review is waiting'
);

select pg_temp.act_as('15300000-0000-0000-0000-0000000000b1');
select is(
  public.get_transaction_review_state('15300000-0000-0000-0000-000000000091') -> 'mine' ->> 'rating',
  '5', 'the buyer sees their own review'
);

select pg_temp.act_as('15300000-0000-0000-0000-0000000000a1');
select is(
  public.get_transaction_review_state('15300000-0000-0000-0000-000000000091') -> 'theirs',
  'null'::jsonb, 'the seller cannot see the buyer''s review yet'
);
select ok(
  (public.get_transaction_review_state('15300000-0000-0000-0000-000000000091') ->> 'their_review_pending')::boolean,
  'the seller is told a review is waiting'
);
select is(
  (select count(*)::int from public.get_user_reviews('15300000-0000-0000-0000-0000000000a1')),
  0, 'the hidden review is not on the seller''s profile'
);
select is(
  public.get_user_review_summary('15300000-0000-0000-0000-0000000000a1') ->> 'count',
  '0', 'the hidden review does not count toward the seller''s rating'
);

-- ── Seller reviews back: both revealed ──────────────────────────────────────────────────────

select lives_ok(
  $$ select public.submit_transaction_review('15300000-0000-0000-0000-000000000091', 4, null) $$,
  'the seller reviews the buyer'
);
select is(
  public.get_transaction_review_state('15300000-0000-0000-0000-000000000091') -> 'theirs' ->> 'comment',
  'Fast shipper, well packed.', 'once both have reviewed, the seller sees the buyer''s review'
);

set local role anon;
select is(
  (select array_agg(rating || ':' || reviewee_role) from public.get_user_reviews('15300000-0000-0000-0000-0000000000a1')),
  array['5:seller'], 'anyone can read the seller''s revealed review, marked as a sale'
);
select is(
  (select count(*)::int from public.get_user_reviews('15300000-0000-0000-0000-0000000000a1', 'buyer')),
  0, 'filtering the seller''s reviews to purchases excludes it'
);
select is(
  public.get_user_review_summary('15300000-0000-0000-0000-0000000000b1'),
  jsonb_build_object('count', 1, 'average', 4.00, 'as_seller', 0, 'as_buyer', 1,
    'distribution', jsonb_build_object('5', 0, '4', 1, '3', 0, '2', 0, '1', 0)),
  'the buyer''s summary counts the seller''s review as a purchase'
);

-- ── One-sided review revealed after 14 days ─────────────────────────────────────────────────

select pg_temp.as_postgres();
insert into public.offers (id, buyer_id, seller_id, status, total_amount)
values ('15300000-0000-0000-0000-0000000000e3', '15300000-0000-0000-0000-0000000000b1', '15300000-0000-0000-0000-0000000000a1', 'completed', 8.00);
insert into public.transactions (id, offer_id, status, completed_at)
values ('15300000-0000-0000-0000-000000000093', '15300000-0000-0000-0000-0000000000e3', 'completed', now() - interval '15 days');
insert into public.transaction_reviews (transaction_id, reviewer_id, reviewee_id, reviewer_role, rating)
values ('15300000-0000-0000-0000-000000000093', '15300000-0000-0000-0000-0000000000b1', '15300000-0000-0000-0000-0000000000a1', 'buyer', 3);

select is(
  public.get_user_review_summary('15300000-0000-0000-0000-0000000000a1') ->> 'count',
  '2', 'a one-sided review shows once 14 days have passed since completion'
);

select pg_temp.act_as('15300000-0000-0000-0000-0000000000a1');
select throws_ok(
  $$ select * from public.transaction_reviews $$,
  '42501', null, 'the table is not readable directly'
);

select * from finish();
rollback;
