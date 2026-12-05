-- ITS-227 (part of ITS-152): carrier + tracking on ship, a `delivered` step, and the
-- auto-confirm deadline.
--
--   transactions  mark_transaction_shipped     seller   pending                  -> shipped    (+ carrier, tracking)
--                 mark_transaction_delivered   buyer    shipped                  -> delivered
--                                              seller   shipped, with tracking   -> delivered
--                 confirm_transaction_receipt  buyer    shipped|delivered        -> completed
--                 dispute_transaction          either   pending|shipped|delivered -> disputed
--
-- auto_confirm_at is when the order completes on its own if nobody confirms or disputes (the
-- job that acts on it is ITS-223):
--   on ship:     shipped_at   + delivery_allowance_days + resolution_window_days
--   on deliver:  delivered_at + resolution_window_days
-- Both lengths live in platform_settings. resolution_window_days is a placeholder until the
-- founders decide it (ITS-207).
--
-- Tracking is optional: cards often go untracked lettermail. Only the seller needs it to mark an
-- order delivered, since without it the seller has nothing to show.

-- ── Settings ───────────────────────────────────────────────────────────────────────────────
create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now()
);

alter table public.platform_settings enable row level security;

drop policy if exists platform_settings_read on public.platform_settings;
create policy platform_settings_read on public.platform_settings
  for select to anon, authenticated using (true);

revoke insert, update, delete on public.platform_settings from anon, authenticated;

drop trigger if exists platform_settings_updated_at on public.platform_settings;
create trigger platform_settings_updated_at
  before update on public.platform_settings
  for each row execute function public.update_updated_at();

insert into public.platform_settings (key, value, description) values
  ('resolution_window_days', '3'::jsonb,
   'ITS-152: days after delivery before an order auto-confirms and the seller is paid. Placeholder until ITS-207.'),
  ('delivery_allowance_days', '14'::jsonb,
   'ITS-152: days after shipping that an order may stay undelivered before the resolution window starts anyway.')
on conflict (key) do nothing;

create or replace function public.platform_setting_int(p_key text, p_default integer)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (value #>> '{}')::integer from public.platform_settings where key = p_key), p_default);
$$;

revoke all on function public.platform_setting_int(text, integer) from public, anon, authenticated;

-- ── Columns ────────────────────────────────────────────────────────────────────────────────
alter table public.transactions
  add column if not exists carrier text
    check (carrier is null or carrier in ('canada_post', 'ups', 'purolator', 'fedex', 'dhl', 'other')),
  add column if not exists tracking_number text
    check (tracking_number is null or tracking_number ~ '^[A-Z0-9]{6,40}$'),
  add column if not exists tracking_url text,
  add column if not exists shipped_at timestamptz,
  add column if not exists delivered_at timestamptz,
  add column if not exists completed_at timestamptz,
  add column if not exists auto_confirm_at timestamptz;

alter table public.transactions drop constraint if exists transactions_status_check;
alter table public.transactions add constraint transactions_status_check
  check (status in ('pending', 'shipped', 'delivered', 'completed', 'disputed'));

-- The ITS-223 job scans for open orders past their deadline.
create index if not exists transactions_auto_confirm_idx
  on public.transactions (auto_confirm_at) where status in ('shipped', 'delivered');

-- Existing rows: best-effort timestamps from updated_at. Open shipped orders get a deadline so
-- they don't stall once ITS-223 runs.
update public.transactions
   set shipped_at = coalesce(shipped_at, updated_at),
       auto_confirm_at = coalesce(auto_confirm_at, updated_at + make_interval(days =>
         public.platform_setting_int('delivery_allowance_days', 14)
         + public.platform_setting_int('resolution_window_days', 3)))
 where status = 'shipped';
update public.transactions
   set completed_at = coalesce(completed_at, transferred_at, updated_at)
 where status = 'completed';

-- ── Tracking URL ───────────────────────────────────────────────────────────────────────────
create or replace function public._tracking_url(p_carrier text, p_tracking_number text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_tracking_number is null then null
    when p_carrier = 'canada_post' then 'https://www.canadapost-postescanada.ca/track-reperage/en#/search?searchFor=' || p_tracking_number
    when p_carrier = 'ups'         then 'https://www.ups.com/track?tracknum=' || p_tracking_number
    when p_carrier = 'purolator'   then 'https://www.purolator.com/en/shipping/tracker?pin=' || p_tracking_number
    when p_carrier = 'fedex'       then 'https://www.fedex.com/fedextrack/?trknbr=' || p_tracking_number
    when p_carrier = 'dhl'         then 'https://www.dhl.com/ca-en/home/tracking/tracking-express.html?submit=1&tracking-id=' || p_tracking_number
    else null
  end;
$$;

revoke all on function public._tracking_url(text, text) from public, anon, authenticated;

-- ── RPCs ───────────────────────────────────────────────────────────────────────────────────

-- Replaces the one-argument version. Callers that pass only p_offer_id still work (the new
-- arguments default to null), so the current app keeps shipping until ITS-225.
drop function if exists public.mark_transaction_shipped(uuid);

create or replace function public.mark_transaction_shipped(
  p_offer_id uuid,
  p_carrier text default null,
  p_tracking_number text default null
)
returns public.transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx public.transactions;
  v_tracking text := nullif(upper(regexp_replace(coalesce(p_tracking_number, ''), '[\s-]', '', 'g')), '');
  v_carrier text := nullif(btrim(lower(p_carrier)), '');
begin
  perform public._lock_transaction_for_transition(p_offer_id, 'seller', array['pending'], 'ship');

  if v_carrier is not null
     and v_carrier not in ('canada_post', 'ups', 'purolator', 'fedex', 'dhl', 'other') then
    raise exception 'Unknown carrier %', p_carrier using errcode = '22023';
  end if;
  if v_tracking is not null and v_carrier is null then
    raise exception 'Choose a carrier for the tracking number' using errcode = '22023';
  end if;
  if v_tracking is not null and v_tracking !~ '^[A-Z0-9]{6,40}$' then
    raise exception 'That tracking number doesn''t look right' using errcode = '22023';
  end if;

  update public.transactions
     set status = 'shipped',
         carrier = v_carrier,
         tracking_number = v_tracking,
         tracking_url = public._tracking_url(v_carrier, v_tracking),
         shipped_at = now(),
         auto_confirm_at = now() + make_interval(days =>
           public.platform_setting_int('delivery_allowance_days', 14)
           + public.platform_setting_int('resolution_window_days', 3))
   where offer_id = p_offer_id
  returning * into v_tx;
  return v_tx;
end;
$$;

create or replace function public.mark_transaction_delivered(p_offer_id uuid)
returns public.transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx public.transactions;
  v_is_seller boolean;
begin
  v_tx := public._lock_transaction_for_transition(p_offer_id, 'either', array['shipped'], 'mark delivered');

  select o.seller_id = auth.uid() into v_is_seller from public.offers o where o.id = p_offer_id;
  if v_is_seller and v_tx.tracking_number is null then
    raise exception 'Add tracking to mark this order delivered, or wait for the buyer to confirm'
      using errcode = '42501';
  end if;

  update public.transactions
     set status = 'delivered',
         delivered_at = now(),
         auto_confirm_at = now() + make_interval(days => public.platform_setting_int('resolution_window_days', 3))
   where offer_id = p_offer_id
  returning * into v_tx;
  return v_tx;
end;
$$;

-- Replaces 20261127000000: also accepts `delivered`, and stamps completed_at.
create or replace function public.confirm_transaction_receipt(p_offer_id uuid)
returns public.transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx public.transactions;
begin
  perform public._lock_transaction_for_transition(p_offer_id, 'buyer', array['shipped', 'delivered'], 'confirm receipt of');
  update public.transactions
     set status = 'completed', completed_at = now(), auto_confirm_at = null
   where offer_id = p_offer_id returning * into v_tx;
  update public.offers set status = 'completed' where id = p_offer_id;
  perform public._transfer_transaction_items(v_tx.id);
  select * into v_tx from public.transactions where id = v_tx.id;
  return v_tx;
end;
$$;

-- Replaces 20261123000000: also accepts `delivered`. A disputed order never auto-confirms.
create or replace function public.dispute_transaction(p_offer_id uuid)
returns public.transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx public.transactions;
begin
  perform public._lock_transaction_for_transition(p_offer_id, 'either', array['pending', 'shipped', 'delivered'], 'dispute');
  update public.transactions set status = 'disputed', auto_confirm_at = null
   where offer_id = p_offer_id returning * into v_tx;
  return v_tx;
end;
$$;

revoke all on function public.mark_transaction_shipped(uuid, text, text) from public, anon;
revoke all on function public.mark_transaction_delivered(uuid) from public, anon;
grant execute on function public.mark_transaction_shipped(uuid, text, text) to authenticated;
grant execute on function public.mark_transaction_delivered(uuid) to authenticated;
