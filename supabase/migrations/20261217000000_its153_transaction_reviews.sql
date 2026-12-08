-- ITS-153: buyer and seller review each other once a transaction is complete.
--
-- Rules:
--   * One review per party per transaction, only once the transaction is `completed`.
--     1–5 stars, an optional comment of up to 500 characters. Reviews can't be edited.
--   * Double-blind: a review is hidden, even from the person it's about, until both parties
--     have reviewed or 14 days have passed since completion. Neither side can write theirs
--     in reaction to the other's. Hidden reviews don't count toward a rating.
--   * Reviews feed the earned "Trusted Seller" badge (ITS-164/166) via
--     get_user_review_summary.
--
-- The table has RLS enabled and no policies: all access goes through the RPCs below, which
-- enforce the reveal rule.

create table public.transaction_reviews (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions (id) on delete cascade,
  reviewer_id uuid not null references auth.users (id) on delete cascade,
  reviewee_id uuid not null references auth.users (id) on delete cascade,
  -- The reviewer's side of the deal: 'buyer' reviews the seller, 'seller' reviews the buyer.
  reviewer_role text not null check (reviewer_role in ('buyer', 'seller')),
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 500),
  created_at timestamptz not null default now(),
  unique (transaction_id, reviewer_id),
  check (reviewer_id <> reviewee_id)
);

create index transaction_reviews_reviewee_idx
  on public.transaction_reviews (reviewee_id, created_at desc);

alter table public.transaction_reviews enable row level security;
revoke all on public.transaction_reviews from anon, authenticated;

-- Days after completion when a one-sided review becomes visible.
create or replace function public._review_reveal_days()
returns integer
language sql
immutable
set search_path = ''
as $$ select 14 $$;

-- Whether a review is visible: both parties reviewed, or the reveal window has passed.
create or replace function public._review_is_revealed(p_review public.transaction_reviews)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
      select 1 from public.transaction_reviews o
      where o.transaction_id = p_review.transaction_id
        and o.reviewer_id = p_review.reviewee_id
    )
    or coalesce(
      (select t.completed_at from public.transactions t where t.id = p_review.transaction_id),
      p_review.created_at
    ) + make_interval(days => public._review_reveal_days()) <= now();
$$;

revoke all on function public._review_is_revealed(public.transaction_reviews)
  from public, anon, authenticated;

-- ── Submit ──────────────────────────────────────────────────────────────────────────────────

create or replace function public.submit_transaction_review(
  p_transaction_id uuid,
  p_rating integer,
  p_comment text default null
)
returns public.transaction_reviews
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tx public.transactions;
  v_offer public.offers;
  v_role text;
  v_reviewee uuid;
  v_comment text := nullif(btrim(coalesce(p_comment, '')), '');
  v_row public.transaction_reviews;
  v_name text;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  select * into v_tx from public.transactions where id = p_transaction_id;
  if not found then
    raise exception 'Transaction not found' using errcode = 'P0002';
  end if;
  select * into v_offer from public.offers where id = v_tx.offer_id;

  if v_offer.buyer_id = v_uid then
    v_role := 'buyer';
    v_reviewee := v_offer.seller_id;
  elsif v_offer.seller_id = v_uid then
    v_role := 'seller';
    v_reviewee := v_offer.buyer_id;
  else
    raise exception 'Only the buyer or seller can review this deal' using errcode = '42501';
  end if;

  if v_tx.status <> 'completed' then
    raise exception 'You can review once the deal is complete' using errcode = '22023';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'Rating must be 1 to 5 stars' using errcode = '22023';
  end if;
  if v_comment is not null and char_length(v_comment) > 500 then
    raise exception 'Keep the review to 500 characters' using errcode = '22023';
  end if;

  insert into public.transaction_reviews
    (transaction_id, reviewer_id, reviewee_id, reviewer_role, rating, comment)
  values (p_transaction_id, v_uid, v_reviewee, v_role, p_rating, v_comment)
  on conflict (transaction_id, reviewer_id) do nothing
  returning * into v_row;

  if v_row.id is null then
    raise exception 'You already reviewed this deal' using errcode = '23505';
  end if;

  -- Tell the other party a review is waiting, without its content (it may still be hidden).
  select coalesce(nullif(up.display_name, ''), up.username, 'Your trading partner')
    into v_name
    from public.user_profile up where up.user_id = v_uid;

  insert into public.notifications (user_id, type, category, priority, title, body, action_url, payload)
  values (
    v_reviewee, 'transaction_review', 'transaction', 'normal',
    'New review',
    coalesce(v_name, 'Your trading partner') || ' reviewed your deal. Leave yours to see it.',
    '/transactions/' || v_tx.offer_id,
    jsonb_build_object('offer_id', v_tx.offer_id, 'transaction_id', v_tx.id)
  );

  return v_row;
end;
$$;

revoke all on function public.submit_transaction_review(uuid, integer, text) from public, anon;
grant execute on function public.submit_transaction_review(uuid, integer, text) to authenticated;

-- ── Per-transaction state (order screen) ────────────────────────────────────────────────────

-- For a party to the transaction: whether they can review, their own review, and the other
-- party's review once it's revealed. `their_review_pending` says the other side has reviewed
-- but it's still hidden.
create or replace function public.get_transaction_review_state(p_transaction_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tx public.transactions;
  v_offer public.offers;
  v_mine public.transaction_reviews;
  v_theirs public.transaction_reviews;
  v_reveal_at timestamptz;
begin
  select * into v_tx from public.transactions where id = p_transaction_id;
  if not found then return null; end if;
  select * into v_offer from public.offers where id = v_tx.offer_id;
  if v_uid is null or v_uid not in (v_offer.buyer_id, v_offer.seller_id) then
    return null;
  end if;

  select * into v_mine from public.transaction_reviews
    where transaction_id = p_transaction_id and reviewer_id = v_uid;
  select * into v_theirs from public.transaction_reviews
    where transaction_id = p_transaction_id and reviewer_id <> v_uid;

  v_reveal_at := v_tx.completed_at + make_interval(days => public._review_reveal_days());

  return jsonb_build_object(
    'can_review', v_tx.status = 'completed' and v_mine.id is null,
    'my_role', case when v_uid = v_offer.buyer_id then 'buyer' else 'seller' end,
    'reveal_at', v_reveal_at,
    'mine', case when v_mine.id is null then null else jsonb_build_object(
      'rating', v_mine.rating, 'comment', v_mine.comment, 'created_at', v_mine.created_at) end,
    'theirs', case when v_theirs.id is not null and public._review_is_revealed(v_theirs)
      then jsonb_build_object(
        'rating', v_theirs.rating, 'comment', v_theirs.comment,
        'created_at', v_theirs.created_at)
      else null end,
    'their_review_pending', v_theirs.id is not null and not public._review_is_revealed(v_theirs)
  );
end;
$$;

revoke all on function public.get_transaction_review_state(uuid) from public, anon;
grant execute on function public.get_transaction_review_state(uuid) to authenticated;

-- ── Profile ─────────────────────────────────────────────────────────────────────────────────

-- Revealed reviews about a user, newest first. p_role filters by the reviewed user's side:
-- 'seller' = reviews from their buyers, 'buyer' = reviews from their sellers, null = all.
create or replace function public.get_user_reviews(
  p_user_id uuid,
  p_role text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid,
  rating smallint,
  comment text,
  created_at timestamptz,
  reviewee_role text,
  reviewer_id uuid,
  reviewer_username text,
  reviewer_display_name text,
  reviewer_avatar_url text
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.rating, r.comment, r.created_at,
         case r.reviewer_role when 'buyer' then 'seller' else 'buyer' end,
         r.reviewer_id, up.username, up.display_name, up.avatar_url
    from public.transaction_reviews r
    left join public.user_profile up on up.user_id = r.reviewer_id
   where r.reviewee_id = p_user_id
     and public._review_is_revealed(r)
     and (p_role is null
          or (p_role = 'seller' and r.reviewer_role = 'buyer')
          or (p_role = 'buyer' and r.reviewer_role = 'seller'))
   order by r.created_at desc, r.id
   limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

-- Average rating and counts over a user's revealed reviews.
create or replace function public.get_user_review_summary(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'count', count(*),
    'average', round(avg(r.rating)::numeric, 2),
    'as_seller', count(*) filter (where r.reviewer_role = 'buyer'),
    'as_buyer', count(*) filter (where r.reviewer_role = 'seller'),
    'distribution', jsonb_build_object(
      '5', count(*) filter (where r.rating = 5),
      '4', count(*) filter (where r.rating = 4),
      '3', count(*) filter (where r.rating = 3),
      '2', count(*) filter (where r.rating = 2),
      '1', count(*) filter (where r.rating = 1))
  )
  from public.transaction_reviews r
  where r.reviewee_id = p_user_id
    and public._review_is_revealed(r);
$$;

-- Profiles are public (web storefronts too), so revealed reviews are readable by anyone.
revoke all on function public.get_user_reviews(uuid, text, integer, integer) from public;
grant execute on function public.get_user_reviews(uuid, text, integer, integer) to anon, authenticated;
revoke all on function public.get_user_review_summary(uuid) from public;
grant execute on function public.get_user_review_summary(uuid) to anon, authenticated;
