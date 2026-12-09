-- ITS-148: Buy Now and paying for orders (Stripe), part 1: the database.
--
-- Founder/owner decisions (ITS-207 Dec 8, ITS-148 Dec 9 2026):
--   * Buy Now is an instant purchase: paying at the asking price creates the order and holds the
--     card. The seller doesn't accept it. Make Offer keeps the accept step, and an accepted offer
--     is paid through the same checkout.
--   * Prices are CAD. The asking price is all-in: sellers include shipping in it, so there's no
--     separate shipping line.
--   * Tax is collected with Stripe Tax (the checkout edge function asks Stripe for it).
--
-- Order lifecycle with payments:
--
--   buy_now() ─────────────┐
--   accept_offer() ────────┴─▶ transaction: status pending, payment_status awaiting_payment,
--                              stock held, payment_due_at set
--      │  checkout edge function: Stripe Tax → _price_transaction() → PaymentIntent
--      │  stripe-webhook payment_intent.succeeded → _mark_transaction_paid()
--      ▼
--   payment_status paid, payout_status held → the seller ships (ITS-152 chain from here)
--
--   Not paid by payment_due_at (cron), or the buyer cancels → payment_status expired,
--   status canceled, offer expired/cancelled, hold released.
--
-- Accepted offers only wait for payment when the `require_payment` flag is on. It ships OFF so
-- the beta loop keeps working until the app's payment screens (ITS-148 part 2) are live; turn it
-- on together with `require_seller_payouts`. Buy Now always takes payment.

-- ── CAD ────────────────────────────────────────────────────────────────────────────────────
-- Existing listings keep their numbers; they're now read as CAD.
alter table public.collection_items drop constraint if exists collection_items_asking_currency_check;
update public.collection_items set asking_currency = 'CAD' where asking_currency is distinct from 'CAD';
alter table public.collection_items alter column asking_currency set default 'CAD';
alter table public.collection_items
  add constraint collection_items_asking_currency_check check (asking_currency in ('CAD'));
comment on column public.collection_items.asking_price_cents is
  'Seller''s all-in asking price per copy (shipping included), CAD cents. Null = sells at the market price (older listings). ITS-134, ITS-148.';

-- ── Settings and flag ──────────────────────────────────────────────────────────────────────
insert into public.platform_settings (key, value, description) values
  ('buy_now_payment_minutes', '30'::jsonb,
   'ITS-148: minutes a Buy Now order holds the card while the buyer pays. Unpaid after that, it''s canceled.'),
  ('offer_payment_hours', '48'::jsonb,
   'ITS-148: hours the buyer has to pay for an accepted offer (when require_payment is on).')
on conflict (key) do nothing;

insert into public.platform_flags (key, enabled, description) values (
  'require_payment',
  false,
  'ITS-148: accepted offers wait for the buyer to pay before the seller can ship. Turn on with require_seller_payouts once the payment screens ship.'
)
on conflict (key) do nothing;

-- ── Offers: kind ───────────────────────────────────────────────────────────────────────────
alter table public.offers
  add column if not exists kind text not null default 'offer';
alter table public.offers drop constraint if exists offers_kind_check;
alter table public.offers add constraint offers_kind_check check (kind in ('offer', 'buy_now'));
comment on column public.offers.kind is
  'ITS-148: offer (negotiated) or buy_now (bought at the asking price; created accepted).';

-- ── Transactions: payment state ────────────────────────────────────────────────────────────
alter table public.transactions
  add column if not exists payment_status text not null default 'not_required',
  add column if not exists payment_due_at timestamptz,
  add column if not exists canceled_at timestamptz,
  add column if not exists stripe_tax_calculation_id text,
  add column if not exists stripe_tax_transaction_id text;

alter table public.transactions drop constraint if exists transactions_payment_status_check;
alter table public.transactions add constraint transactions_payment_status_check
  check (payment_status in ('not_required', 'awaiting_payment', 'paid', 'expired'));

alter table public.transactions drop constraint if exists transactions_status_check;
alter table public.transactions add constraint transactions_status_check
  check (status in ('pending', 'shipped', 'delivered', 'completed', 'disputed', 'canceled'));

comment on column public.transactions.payment_status is
  'ITS-148: not_required (before payments, or require_payment off), awaiting_payment, paid, or expired (not paid in time / buyer canceled).';

create index if not exists transactions_payment_due_idx
  on public.transactions (payment_due_at) where payment_status = 'awaiting_payment';
create unique index if not exists transactions_payment_intent_idx
  on public.transactions (stripe_payment_intent_id) where stripe_payment_intent_id is not null;

-- Stripe customer per buyer (saved cards, ITS-151 scope). Written by the checkout function only.
create table if not exists public.stripe_customers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id text not null unique,
  created_at timestamptz not null default now()
);
alter table public.stripe_customers enable row level security;
drop policy if exists stripe_customers_read_own on public.stripe_customers;
create policy stripe_customers_read_own on public.stripe_customers
  for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.stripe_customers from anon, authenticated;

-- New transactions wait for payment when require_payment is on. buy_now() sets its own state.
create or replace function public._transaction_payment_defaults()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.payment_status = 'not_required' and public.platform_flag('require_payment') then
    new.payment_status := 'awaiting_payment';
    new.payment_due_at := coalesce(
      new.payment_due_at,
      now() + make_interval(hours => public.platform_setting_int('offer_payment_hours', 48))
    );
  end if;
  return new;
end;
$$;

drop trigger if exists transactions_payment_defaults on public.transactions;
create trigger transactions_payment_defaults
  before insert on public.transactions
  for each row execute function public._transaction_payment_defaults();

-- An unpaid order can't move along the chain (or be disputed; the buyer cancels it instead),
-- and the parties can't change payment state.
create or replace function public._guard_transaction_payment()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') and (
       new.payment_status is distinct from old.payment_status
    or new.payment_due_at is distinct from old.payment_due_at
    or new.paid_at is distinct from old.paid_at
    or new.payout_status is distinct from old.payout_status
    or new.stripe_payment_intent_id is distinct from old.stripe_payment_intent_id
    or new.stripe_tax_calculation_id is distinct from old.stripe_tax_calculation_id
    or new.stripe_tax_transaction_id is distinct from old.stripe_tax_transaction_id
    or new.canceled_at is distinct from old.canceled_at
  ) then
    raise exception 'payment details can''t be changed directly' using errcode = '42501';
  end if;

  if new.status is distinct from old.status
     and new.status in ('shipped', 'delivered', 'completed', 'disputed')
     and new.payment_status in ('awaiting_payment', 'expired') then
    -- The app matches on the ORDER_UNPAID prefix.
    raise exception 'ORDER_UNPAID: this order hasn''t been paid yet' using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists transactions_guard_payment on public.transactions;
create trigger transactions_guard_payment
  before update on public.transactions
  for each row execute function public._guard_transaction_payment();

-- ── Offer notifications: Buy Now and unpaid expiry ─────────────────────────────────────────
create or replace function public.notify_offer_parties()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  fmt_amount text;
  v_note text;
begin
  -- total_amount is in cents.
  fmt_amount := '$' || to_char(new.total_amount / 100.0, 'FM999999990.00');

  -- Buy Now (ITS-148): the seller hears about the order once it's paid (_mark_transaction_paid),
  -- not when the unpaid order is created or expires.
  if new.kind = 'buy_now' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    insert into public.notifications
      (user_id, type, category, priority, title, body, action_url, payload)
    values (
      new.seller_id, 'offer_received', 'offer', 'high',
      'New Offer Received',
      'You received a new offer for ' || fmt_amount,
      '/offers?view=inbox',
      jsonb_build_object('offer_id', new.id, 'buyer_id', new.buyer_id, 'total_amount', new.total_amount)
    );

  elsif tg_op = 'UPDATE' and old.status is distinct from new.status then
    case new.status
      -- Seller countered: the buyer's move.
      when 'countered' then
        insert into public.notifications
          (user_id, type, category, priority, title, body, action_url, payload)
        values (
          new.buyer_id, 'offer_countered', 'offer', 'high',
          'Counteroffer Received',
          'The seller countered with ' || fmt_amount || '.',
          '/offers?view=my-offers',
          jsonb_build_object('offer_id', new.id, 'seller_id', new.seller_id, 'total_amount', new.total_amount)
        );

      -- Back to pending only happens when the buyer counters a counter.
      when 'pending' then
        insert into public.notifications
          (user_id, type, category, priority, title, body, action_url, payload)
        values (
          new.seller_id, 'offer_countered', 'offer', 'high',
          'Counteroffer Received',
          'The buyer countered with ' || fmt_amount || '.',
          '/offers?view=inbox',
          jsonb_build_object('offer_id', new.id, 'buyer_id', new.buyer_id, 'total_amount', new.total_amount)
        );

      when 'accepted' then
        if old.status = 'countered' then
          insert into public.notifications
            (user_id, type, category, priority, title, body, action_url, payload)
          values (
            new.seller_id, 'offer_accepted', 'offer', 'high',
            'Counteroffer Accepted!',
            'The buyer accepted your counteroffer of ' || fmt_amount || '.',
            '/offers?view=inbox',
            jsonb_build_object('offer_id', new.id, 'buyer_id', new.buyer_id, 'total_amount', new.total_amount)
          );
        else
          insert into public.notifications
            (user_id, type, category, priority, title, body, action_url, payload)
          values (
            new.buyer_id, 'offer_accepted', 'offer', 'high',
            'Offer Accepted!',
            'Your offer of ' || fmt_amount || ' was accepted.',
            '/offers?view=my-offers',
            jsonb_build_object('offer_id', new.id, 'seller_id', new.seller_id, 'total_amount', new.total_amount)
          );
        end if;

      when 'declined' then
        insert into public.notifications
          (user_id, type, category, priority, title, body, action_url, payload)
        values (
          new.buyer_id, 'offer_declined', 'offer', 'normal',
          'Offer Declined',
          'Your offer of ' || fmt_amount || ' was declined.',
          '/offers?view=my-offers',
          jsonb_build_object('offer_id', new.id, 'seller_id', new.seller_id, 'total_amount', new.total_amount)
        );

      when 'cancelled' then
        insert into public.notifications
          (user_id, type, category, priority, title, body, action_url, payload)
        values (
          new.seller_id, 'offer_cancelled', 'offer', 'normal',
          'Offer Cancelled',
          'A buyer cancelled their offer of ' || fmt_amount || '.',
          '/offers?view=inbox',
          jsonb_build_object('offer_id', new.id, 'buyer_id', new.buyer_id, 'total_amount', new.total_amount)
        );

      -- Both sides hear about it; the body says whose response was missing.
      when 'expired' then
        v_note := case old.status
                    when 'countered' then 'the buyer didn''t respond to the counteroffer in time'
                    when 'accepted' then 'the buyer didn''t pay in time'
                    else 'the seller didn''t respond in time'
                  end;
        insert into public.notifications
          (user_id, type, category, priority, title, body, action_url, payload)
        values
          (new.buyer_id, 'offer_expired', 'offer', 'normal',
           'Offer Expired',
           'Your offer of ' || fmt_amount || ' expired: ' || v_note || '.',
           '/offers?view=my-offers',
           jsonb_build_object('offer_id', new.id, 'seller_id', new.seller_id, 'total_amount', new.total_amount)),
          (new.seller_id, 'offer_expired', 'offer', 'normal',
           'Offer Expired',
           'An offer of ' || fmt_amount || ' expired: ' || v_note || '.',
           '/offers?view=inbox',
           jsonb_build_object('offer_id', new.id, 'buyer_id', new.buyer_id, 'total_amount', new.total_amount));

      else
        null;
    end case;
  end if;

  return new;
end;
$function$

;

-- ── Buy Now ────────────────────────────────────────────────────────────────────────────────
-- Creates an accepted buy_now offer at the asking price and its order, holding the copies
-- until payment_due_at. The app then opens checkout for the returned transaction.
create or replace function public.buy_now(
  p_listing_item_id uuid,
  p_quantity integer default 1,
  p_card_snapshot jsonb default null
)
returns public.transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_item public.collection_items;
  v_offer public.offers;
  v_tx public.transactions;
  v_qty integer := coalesce(p_quantity, 1);
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if v_qty <= 0 then
    raise exception 'Quantity must be at least 1' using errcode = '22023';
  end if;

  select * into v_item from public.collection_items where id = p_listing_item_id for update;
  if not found then
    raise exception 'This listing is no longer available' using errcode = 'P0002';
  end if;
  if v_item.user_id = v_uid then
    raise exception 'You cannot buy your own listing' using errcode = '22023';
  end if;
  if v_item.asking_price_cents is null then
    raise exception 'This listing has no asking price; make an offer instead' using errcode = '22023';
  end if;
  if not exists (
    select 1
      from public.collections col
      join public.storefronts sf on sf.user_id = v_item.user_id and sf.is_listed and col.id = any (sf.collection_ids)
     where col.id = v_item.collection_id and coalesce(col.is_storefront, false)
  ) then
    raise exception 'This card is not listed for sale' using errcode = '22023';
  end if;
  if v_item.quantity - v_item.held_quantity < v_qty then
    raise exception 'Only % of this card are available', greatest(v_item.quantity - v_item.held_quantity, 0)
      using errcode = '22023';
  end if;
  -- The charge pays the seller directly, so they need active payouts whatever the flag says.
  if not public.seller_payouts_ready(v_item.user_id) then
    raise exception 'SELLER_PAYOUTS_REQUIRED: the seller needs to finish payout setup before this sale can go ahead'
      using errcode = '22023';
  end if;

  insert into public.offers (buyer_id, seller_id, status, kind, total_amount)
  values (v_uid, v_item.user_id, 'accepted', 'buy_now', v_item.asking_price_cents * v_qty)
  returning * into v_offer;

  insert into public.offer_items (offer_id, collection_item_id, quantity, offered_price_per_unit, card_snapshot)
  values (v_offer.id, v_item.id, v_qty, v_item.asking_price_cents,
          coalesce(nullif(p_card_snapshot, 'null'::jsonb), '{}'::jsonb)
            || jsonb_build_object('listing_price', v_item.asking_price_cents));

  insert into public.transactions (offer_id, holds_stock, payment_status, payment_due_at)
  values (v_offer.id, true, 'awaiting_payment',
          now() + make_interval(mins => public.platform_setting_int('buy_now_payment_minutes', 30)))
  returning * into v_tx;

  update public.collection_items set held_quantity = held_quantity + v_qty where id = v_item.id;

  return v_tx;
end;
$$;

revoke all on function public.buy_now(uuid, integer, jsonb) from public, anon;
grant execute on function public.buy_now(uuid, integer, jsonb) to authenticated;

-- ── Ending an unpaid order ─────────────────────────────────────────────────────────────────
-- Shared by the expiry cron and the buyer's cancel. Releases the hold and closes the offer.
-- Caller holds the transaction row lock.
create or replace function public._end_unpaid_transaction(p_tx public.transactions, p_offer_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.transactions
     set payment_status = 'expired', status = 'canceled', canceled_at = now()
   where id = p_tx.id;

  if p_tx.holds_stock then
    update public.collection_items ci
       set held_quantity = greatest(0, ci.held_quantity - r.qty)
      from (select collection_item_id, sum(quantity) as qty
              from public.offer_items where offer_id = p_tx.offer_id
             group by collection_item_id) r
     where ci.id = r.collection_item_id;
  end if;

  update public.offers set status = p_offer_status where id = p_tx.offer_id;
end;
$$;

revoke all on function public._end_unpaid_transaction(public.transactions, text) from public, anon, authenticated;

-- The buyer backs out before paying (e.g. closes checkout on a Buy Now).
create or replace function public.cancel_unpaid_transaction(p_offer_id uuid)
returns public.transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx public.transactions;
begin
  select t.* into v_tx
    from public.transactions t
    join public.offers o on o.id = t.offer_id
   where t.offer_id = p_offer_id and o.buyer_id = auth.uid()
   for update of t;
  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;
  if v_tx.payment_status <> 'awaiting_payment' then
    raise exception 'Only an unpaid order can be canceled this way' using errcode = '22023';
  end if;

  perform public._end_unpaid_transaction(v_tx, 'cancelled');
  select * into v_tx from public.transactions where id = v_tx.id;
  return v_tx;
end;
$$;

revoke all on function public.cancel_unpaid_transaction(uuid) from public, anon;
grant execute on function public.cancel_unpaid_transaction(uuid) to authenticated;

-- Cron: unpaid orders past their due time. A payment that lands after this is refunded by the
-- webhook (_mark_transaction_paid returns 'expired').
create or replace function public.expire_unpaid_transactions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx public.transactions;
  v_n integer := 0;
begin
  for v_tx in
    select * from public.transactions
     where payment_status = 'awaiting_payment' and payment_due_at < now()
     order by payment_due_at
     for update skip locked
  loop
    perform public._end_unpaid_transaction(v_tx, 'expired');
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

revoke all on function public.expire_unpaid_transactions() from public, anon, authenticated;

select cron.unschedule('order-payment-expiry')
 where exists (select 1 from cron.job where jobname = 'order-payment-expiry');
select cron.schedule('order-payment-expiry', '*/5 * * * *', $$ select public.expire_unpaid_transactions(); $$);

-- ── Payment received (webhook) ─────────────────────────────────────────────────────────────
-- Returns what happened so the webhook can act: 'paid', 'already_paid', 'expired' (refund it),
-- 'amount_mismatch' (refund it and alert) or 'not_found'.
create or replace function public._mark_transaction_paid(
  p_payment_intent_id text,
  p_transaction_id uuid,
  p_amount_cents integer,
  p_stripe_fee_cents integer default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx public.transactions;
  v_seller uuid;
  v_title text;
begin
  select * into v_tx from public.transactions where id = p_transaction_id for update;
  if not found then
    return 'not_found';
  end if;
  if v_tx.payment_status = 'paid' then
    if v_tx.stripe_fee_cents is null and p_stripe_fee_cents is not null then
      update public.transactions set stripe_fee_cents = p_stripe_fee_cents where id = v_tx.id;
    end if;
    return 'already_paid';
  end if;
  if v_tx.payment_status <> 'awaiting_payment' then
    return 'expired';
  end if;
  if v_tx.buyer_total_cents is distinct from p_amount_cents then
    return 'amount_mismatch';
  end if;

  update public.transactions
     set payment_status = 'paid',
         paid_at = now(),
         payout_status = 'held',
         payment_due_at = null,
         stripe_payment_intent_id = p_payment_intent_id,
         stripe_fee_cents = p_stripe_fee_cents
   where id = v_tx.id
  returning * into v_tx;

  select o.seller_id into v_seller from public.offers o where o.id = v_tx.offer_id;
  select coalesce(oi.card_snapshot ->> 'title', 'a card') into v_title
    from public.offer_items oi where oi.offer_id = v_tx.offer_id limit 1;

  perform public._notify_transaction(
    v_seller, 'transaction_paid', 'high', 'New order',
    'Paid C$' || to_char(v_tx.item_amount_cents / 100.0, 'FM999999990.00') || ' for ' || v_title
      || '. Ship it to the buyer.',
    v_tx
  );
  return 'paid';
end;
$$;

revoke all on function public._mark_transaction_paid(text, uuid, integer, integer) from public, anon, authenticated;
grant execute on function public._mark_transaction_paid(text, uuid, integer, integer) to service_role;
