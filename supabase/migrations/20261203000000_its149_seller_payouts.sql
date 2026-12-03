-- ITS-149: seller payout onboarding (Stripe Connect) and the payout-release mechanism.
--
-- * seller_payment_accounts: one Stripe connected account (Accounts v2, recipient) per seller,
--   with the status Stripe reports. Written only by edge functions (service role); sellers can
--   read their own row.
-- * stripe_events: processed webhook event ids, so redelivered or out-of-order events are
--   applied once (ITS-208 saw payment_intent.succeeded arrive before .created).
-- * transactions payout columns: ITS-148 fills the payment side (paid_at, transfer, seller
--   amount); stripe-payout-release (service-only) pays the seller and records the payout.
-- * Gate on first sale: when the `require_seller_payouts` flag is on, a transaction can't be
--   created for a seller whose payouts aren't active. It ships OFF on staging, because there is
--   no payment step yet (ITS-148) and the beta loop must keep working until there is.
-- See docs/payments/provider-decision.md.

-- ── Flags ──────────────────────────────────────────────────────────────────────────────────
create table if not exists public.platform_flags (
  key text primary key,
  enabled boolean not null default false,
  description text,
  updated_at timestamptz not null default now()
);

alter table public.platform_flags enable row level security;

drop policy if exists platform_flags_read on public.platform_flags;
create policy platform_flags_read on public.platform_flags
  for select to anon, authenticated using (true);

insert into public.platform_flags (key, enabled, description)
values (
  'require_seller_payouts',
  false,
  'ITS-149: sellers must finish Stripe payout onboarding before a sale (accepted offer / Buy Now) can be created. Turn on once ITS-148 adds the payment step.'
)
on conflict (key) do nothing;

create or replace function public.platform_flag(p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select enabled from public.platform_flags where key = p_key), false);
$$;

revoke all on function public.platform_flag(text) from public;
grant execute on function public.platform_flag(text) to anon, authenticated, service_role;

-- ── Seller payment accounts ───────────────────────────────────────────────────────────────
create table if not exists public.seller_payment_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_account_id text not null unique,
  details_submitted boolean not null default false,
  transfers_active boolean not null default false,
  payouts_active boolean not null default false,
  -- Requirement keys Stripe still needs (e.g. identity.attestations.terms_of_service.account.date).
  requirements_due text[] not null default '{}',
  -- Set when Stripe restricts the account for a reason other than missing info.
  disabled_reason text,
  synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.seller_payment_accounts enable row level security;

drop policy if exists seller_payment_accounts_select_own on public.seller_payment_accounts;
create policy seller_payment_accounts_select_own on public.seller_payment_accounts
  for select to authenticated using (user_id = (select auth.uid()));

revoke insert, update, delete on public.seller_payment_accounts from anon, authenticated;

drop trigger if exists seller_payment_accounts_updated_at on public.seller_payment_accounts;
create trigger seller_payment_accounts_updated_at
  before update on public.seller_payment_accounts
  for each row execute function public.update_updated_at();

-- Whether a user can be paid out. Used by the sale gate, and by the app (own row) to show state.
create or replace function public.seller_payouts_ready(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select spa.details_submitted and spa.transfers_active and spa.payouts_active
       from public.seller_payment_accounts spa
      where spa.user_id = p_user_id),
    false
  );
$$;

revoke all on function public.seller_payouts_ready(uuid) from public, anon;
grant execute on function public.seller_payouts_ready(uuid) to authenticated, service_role;

-- ── Webhook idempotency ───────────────────────────────────────────────────────────────────
create table if not exists public.stripe_events (
  id text primary key,
  type text not null,
  -- Connected account the event came from; null for platform events.
  account text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text
);

alter table public.stripe_events enable row level security;
revoke all on public.stripe_events from anon, authenticated;

-- ── Transaction payout columns ────────────────────────────────────────────────────────────
alter table public.transactions
  add column if not exists paid_at timestamptz,
  add column if not exists stripe_payment_intent_id text,
  add column if not exists stripe_transfer_id text,
  add column if not exists seller_amount_cents integer check (seller_amount_cents is null or seller_amount_cents >= 0),
  add column if not exists payout_status text not null default 'none'
    check (payout_status in ('none', 'held', 'pending', 'paid', 'failed', 'canceled')),
  add column if not exists stripe_payout_id text,
  add column if not exists payout_released_at timestamptz;

create unique index if not exists transactions_stripe_payout_id_key
  on public.transactions (stripe_payout_id) where stripe_payout_id is not null;
create index if not exists transactions_payout_held_idx
  on public.transactions (paid_at) where payout_status = 'held';

-- ── Gate on first sale ────────────────────────────────────────────────────────────────────
create or replace function public._require_seller_payouts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seller uuid;
begin
  if not public.platform_flag('require_seller_payouts') then
    return new;
  end if;

  select o.seller_id into v_seller from public.offers o where o.id = new.offer_id;
  if v_seller is not null and not public.seller_payouts_ready(v_seller) then
    -- The app matches on the SELLER_PAYOUTS_REQUIRED prefix to send the seller to payout setup.
    raise exception 'SELLER_PAYOUTS_REQUIRED: the seller needs to finish payout setup before this sale can go ahead'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists transactions_require_seller_payouts on public.transactions;
create trigger transactions_require_seller_payouts
  before insert on public.transactions
  for each row execute function public._require_seller_payouts();

-- ── Admin visibility: payouts approaching Stripe's 90-day manual-payout limit ──────────────
-- Stripe pays out held funds itself after 90 days. Anything held for 75+ days needs a decision
-- (release, refund or escalate) before then. Read from Retool (admin console, ITS-114/116).
create or replace function admin.payouts_nearing_hold_limit(p_min_days integer default 75)
returns table (
  transaction_id uuid,
  seller_id uuid,
  status text,
  seller_amount_cents integer,
  paid_at timestamptz,
  days_held integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform admin._require_role();

  return query
  select t.id, o.seller_id, t.status, t.seller_amount_cents, t.paid_at,
         extract(day from now() - t.paid_at)::integer
    from public.transactions t
    join public.offers o on o.id = t.offer_id
   where t.payout_status = 'held'
     and t.paid_at is not null
     and t.paid_at < now() - make_interval(days => p_min_days)
   order by t.paid_at;
end;
$$;

revoke all on function admin.payouts_nearing_hold_limit(integer) from public, anon;
grant execute on function admin.payouts_nearing_hold_limit(integer) to authenticated;
