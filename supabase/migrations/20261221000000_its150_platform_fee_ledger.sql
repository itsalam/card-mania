-- ITS-150: platform fee calculation and per-order fee ledger.
--
-- Founder decisions (ITS-207, Dec 8 2026): the founders want to experiment with who pays card
-- processing while they learn the margins, so nothing here is a fixed rule. Every input is a
-- platform_settings key that an owner can change from Retool (admin.set_pricing_setting) without
-- an app release:
--
--   platform_fee_bps          150        the platform fee, in basis points (1.5%)
--   platform_fee_payer        "seller"   who pays the platform fee: seller | buyer
--   platform_fee_base         "item"     what the fee is a share of: item | item_shipping | item_shipping_tax
--   processing_fee_payer      "platform" who covers Stripe's costs: platform | buyer | seller
--   processing_fee_bps        290        Stripe card processing, percent part (2.9%)
--   processing_fee_fixed_cents 30        Stripe card processing, fixed part
--   payout_fee_bps            25         Stripe Connect payout, percent part (0.25%)
--   payout_fee_fixed_cents    25         Stripe Connect payout, fixed part
--   collect_tax               true       collect sales tax at checkout (ITS-207: yes at beta)
--   tax_fee_bps               50         Stripe Tax, percent part (0.5%), when tax is collected
--   tax_fee_min_cents         50         Stripe Tax, minimum per order
--
-- Stripe Tax (ITS-148) costs 0.5% or 50¢ per order, whichever is more; it's estimated on the item
-- and tax and counted with the other Stripe costs, so whoever covers processing covers it too.
--
-- Defaults match today's model (platform-owned pricing, docs/payments/provider-decision.md): the
-- seller pays the 1.5% and the platform absorbs Stripe's costs. The starting option and the fee
-- base are still open founder questions in Basecamp.
--
-- Money flow per order (a Stripe destination charge, ITS-148):
--   charge (buyer_total)  = item + shipping + tax + buyer's fees
--   seller_amount         = item + shipping − seller's fees      (transferred to the seller)
--   application_fee       = charge − seller_amount               (kept by the platform)
--   platform_net          = application_fee − tax − Stripe processing − payout fee
-- Tax stays with the platform, which collects and remits it as the marketplace operator.
--
-- When the buyer covers processing, the charge is grossed up so that, after Stripe takes its
-- percentage of the whole charge, the platform still has the processing and payout costs covered.
--
-- public.quote_order_pricing() does the arithmetic (the app calls it to show totals);
-- public._price_transaction() stores a quote on an order before payment and freezes it once paid.
-- Every stored order keeps the settings it was priced with, so options can be compared later
-- (admin.fee_summary).

-- ── Settings ───────────────────────────────────────────────────────────────────────────────
insert into public.platform_settings (key, value, description) values
  ('platform_fee_bps', '150'::jsonb,
   'ITS-150: platform fee in basis points (150 = 1.5%).'),
  ('platform_fee_payer', '"seller"'::jsonb,
   'ITS-150: who pays the platform fee: seller (taken from the payout) or buyer (added to the total).'),
  ('platform_fee_base', '"item"'::jsonb,
   'ITS-150: what the platform fee is a share of: item, item_shipping or item_shipping_tax. Open founder question.'),
  ('processing_fee_payer', '"platform"'::jsonb,
   'ITS-150 / ITS-207: who covers Stripe processing and payout costs: platform, buyer (service fee) or seller (taken from the payout). Founders are experimenting.'),
  ('processing_fee_bps', '290'::jsonb,
   'ITS-150: Stripe card processing, percent part, in basis points (domestic card, CAD).'),
  ('processing_fee_fixed_cents', '30'::jsonb,
   'ITS-150: Stripe card processing, fixed part, in cents.'),
  ('payout_fee_bps', '25'::jsonb,
   'ITS-150: Stripe Connect payout fee, percent part, in basis points.'),
  ('payout_fee_fixed_cents', '25'::jsonb,
   'ITS-150: Stripe Connect payout fee, fixed part, in cents.'),
  ('collect_tax', 'true'::jsonb,
   'ITS-207 / ITS-148: collect sales tax (Stripe Tax) at checkout. Decided: yes at beta.'),
  ('tax_fee_bps', '50'::jsonb,
   'ITS-148: Stripe Tax fee, percent part, in basis points. Only charged when tax is collected.'),
  ('tax_fee_min_cents', '50'::jsonb,
   'ITS-148: Stripe Tax fee, minimum per order, in cents.')
on conflict (key) do nothing;

create or replace function public.platform_setting_text(p_key text, p_default text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select value #>> '{}' from public.platform_settings where key = p_key), p_default);
$$;

revoke all on function public.platform_setting_text(text, text) from public, anon, authenticated;

-- ── Quote ──────────────────────────────────────────────────────────────────────────────────
create or replace function public.quote_order_pricing(
  p_item_cents integer,
  p_shipping_cents integer default 0,
  p_tax_cents integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_fee_bps     integer := public.platform_setting_int('platform_fee_bps', 150);
  v_fee_payer   text    := public.platform_setting_text('platform_fee_payer', 'seller');
  v_fee_base    text    := public.platform_setting_text('platform_fee_base', 'item');
  v_proc_payer  text    := public.platform_setting_text('processing_fee_payer', 'platform');
  v_proc_bps    integer := public.platform_setting_int('processing_fee_bps', 290);
  v_proc_fixed  integer := public.platform_setting_int('processing_fee_fixed_cents', 30);
  v_po_bps      integer := public.platform_setting_int('payout_fee_bps', 25);
  v_po_fixed    integer := public.platform_setting_int('payout_fee_fixed_cents', 25);
  v_tax_on      boolean := public.platform_setting_text('collect_tax', 'true') = 'true';
  v_taxfee_bps  integer := public.platform_setting_int('tax_fee_bps', 50);
  v_taxfee_min  integer := public.platform_setting_int('tax_fee_min_cents', 50);

  v_item     integer := coalesce(p_item_cents, 0);
  v_ship     integer := coalesce(p_shipping_cents, 0);
  v_tax      integer := coalesce(p_tax_cents, 0);
  v_goods    integer;
  v_base     integer;
  v_fee      integer;
  v_buyer_pf integer;
  v_seller_pf integer;
  v_seller_gross integer;
  v_charge   integer;
  v_proc     integer;
  v_payout   integer;
  v_seller   integer;
  v_service  integer := 0;
  v_pre      integer;
  v_taxfee   integer;
begin
  if v_item <= 0 or v_ship < 0 or v_tax < 0 then
    raise exception 'item must be more than 0 cents; shipping and tax can''t be negative'
      using errcode = '22023';
  end if;

  -- Unknown setting values fall back to the defaults rather than failing a checkout.
  if v_fee_payer not in ('seller', 'buyer') then v_fee_payer := 'seller'; end if;
  if v_fee_base not in ('item', 'item_shipping', 'item_shipping_tax') then v_fee_base := 'item'; end if;
  if v_proc_payer not in ('platform', 'buyer', 'seller') then v_proc_payer := 'platform'; end if;

  v_goods := v_item + v_ship;
  v_base := v_item
    + case when v_fee_base in ('item_shipping', 'item_shipping_tax') then v_ship else 0 end
    + case when v_fee_base = 'item_shipping_tax' then v_tax else 0 end;
  v_fee := round(v_base * v_fee_bps / 10000.0)::integer;
  v_buyer_pf := case when v_fee_payer = 'buyer' then v_fee else 0 end;
  v_seller_pf := v_fee - v_buyer_pf;
  v_seller_gross := greatest(v_goods - v_seller_pf, 0);
  v_taxfee := case when v_tax_on
                   then greatest(round((v_goods + v_tax) * v_taxfee_bps / 10000.0)::integer, v_taxfee_min)
                   else 0 end;

  if v_proc_payer = 'buyer' then
    v_seller := v_seller_gross;
    v_payout := round(v_seller * v_po_bps / 10000.0)::integer + v_po_fixed;
    v_pre := v_goods + v_tax + v_buyer_pf + v_payout + v_taxfee;
    -- Smallest charge whose processing fee still leaves v_pre after Stripe's cut.
    v_charge := ceil((v_pre + v_proc_fixed) / (1 - v_proc_bps / 10000.0))::integer;
    v_proc := round(v_charge * v_proc_bps / 10000.0)::integer + v_proc_fixed;
    v_service := v_charge - (v_goods + v_tax + v_buyer_pf);
  elsif v_proc_payer = 'seller' then
    v_charge := v_goods + v_tax + v_buyer_pf;
    v_proc := round(v_charge * v_proc_bps / 10000.0)::integer + v_proc_fixed;
    v_payout := round(greatest(v_seller_gross - v_proc - v_taxfee, 0) * v_po_bps / 10000.0)::integer + v_po_fixed;
    v_seller := greatest(v_seller_gross - v_proc - v_taxfee - v_payout, 0);
  else
    v_charge := v_goods + v_tax + v_buyer_pf;
    v_proc := round(v_charge * v_proc_bps / 10000.0)::integer + v_proc_fixed;
    v_seller := v_seller_gross;
    v_payout := round(v_seller * v_po_bps / 10000.0)::integer + v_po_fixed;
  end if;

  return jsonb_build_object(
    'item_cents', v_item,
    'shipping_cents', v_ship,
    'tax_cents', v_tax,
    'platform_fee_cents', v_fee,
    'platform_fee_base_cents', v_base,
    'buyer_platform_fee_cents', v_buyer_pf,
    'buyer_service_fee_cents', v_service,
    'buyer_fee_cents', v_buyer_pf + v_service,
    'buyer_total_cents', v_charge,
    'seller_amount_cents', v_seller,
    'application_fee_cents', v_charge - v_seller,
    'processing_fee_estimate_cents', v_proc,
    'payout_fee_estimate_cents', v_payout,
    'tax_fee_estimate_cents', v_taxfee,
    'platform_net_estimate_cents', v_charge - v_seller - v_tax - v_proc - v_payout - v_taxfee,
    'settings', jsonb_build_object(
      'platform_fee_bps', v_fee_bps,
      'platform_fee_payer', v_fee_payer,
      'platform_fee_base', v_fee_base,
      'processing_fee_payer', v_proc_payer,
      'processing_fee_bps', v_proc_bps,
      'processing_fee_fixed_cents', v_proc_fixed,
      'payout_fee_bps', v_po_bps,
      'payout_fee_fixed_cents', v_po_fixed,
      'collect_tax', v_tax_on,
      'tax_fee_bps', v_taxfee_bps,
      'tax_fee_min_cents', v_taxfee_min
    )
  );
end;
$$;

revoke all on function public.quote_order_pricing(integer, integer, integer) from public, anon;
grant execute on function public.quote_order_pricing(integer, integer, integer) to authenticated, service_role;

-- ── Ledger columns ─────────────────────────────────────────────────────────────────────────
alter table public.transactions
  add column if not exists item_amount_cents integer,
  add column if not exists shipping_amount_cents integer,
  add column if not exists tax_amount_cents integer,
  add column if not exists platform_fee_cents integer,
  add column if not exists platform_fee_base_cents integer,
  add column if not exists platform_fee_payer text,
  add column if not exists processing_fee_payer text,
  add column if not exists buyer_fee_cents integer,
  add column if not exists buyer_total_cents integer,
  add column if not exists application_fee_cents integer,
  add column if not exists processing_fee_estimate_cents integer,
  add column if not exists payout_fee_estimate_cents integer,
  add column if not exists tax_fee_estimate_cents integer,
  add column if not exists stripe_fee_cents integer,
  add column if not exists pricing jsonb,
  add column if not exists priced_at timestamptz;

alter table public.transactions drop constraint if exists transactions_platform_fee_payer_check;
alter table public.transactions add constraint transactions_platform_fee_payer_check
  check (platform_fee_payer is null or platform_fee_payer in ('seller', 'buyer'));
alter table public.transactions drop constraint if exists transactions_processing_fee_payer_check;
alter table public.transactions add constraint transactions_processing_fee_payer_check
  check (processing_fee_payer is null or processing_fee_payer in ('platform', 'buyer', 'seller'));
alter table public.transactions drop constraint if exists transactions_fee_amounts_check;
alter table public.transactions add constraint transactions_fee_amounts_check
  check (
    coalesce(item_amount_cents, 0) >= 0 and coalesce(shipping_amount_cents, 0) >= 0
    and coalesce(tax_amount_cents, 0) >= 0 and coalesce(platform_fee_cents, 0) >= 0
    and coalesce(buyer_fee_cents, 0) >= 0 and coalesce(buyer_total_cents, 0) >= 0
    and coalesce(stripe_fee_cents, 0) >= 0
  );

comment on column public.transactions.pricing is
  'ITS-150: the full quote_order_pricing() result the order was priced with, including the settings in force.';
comment on column public.transactions.stripe_fee_cents is
  'ITS-150: Stripe''s actual processing fee, from the charge''s balance transaction (set by the payment webhook, ITS-148).';
comment on column public.transactions.application_fee_cents is
  'ITS-150: what the platform keeps from the charge (Stripe application_fee_amount): buyer_total − seller_amount.';

-- Columns the order's parties must not change: they come from pricing and Stripe only. The
-- transactions_update policy lets the buyer and seller update their row, so guard these here.
-- current_user is the caller only for direct table writes; security-definer RPCs run as the owner.
create or replace function public._guard_transaction_pricing()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') and (
       new.item_amount_cents is distinct from old.item_amount_cents
    or new.shipping_amount_cents is distinct from old.shipping_amount_cents
    or new.tax_amount_cents is distinct from old.tax_amount_cents
    or new.platform_fee_cents is distinct from old.platform_fee_cents
    or new.platform_fee_base_cents is distinct from old.platform_fee_base_cents
    or new.platform_fee_payer is distinct from old.platform_fee_payer
    or new.processing_fee_payer is distinct from old.processing_fee_payer
    or new.buyer_fee_cents is distinct from old.buyer_fee_cents
    or new.buyer_total_cents is distinct from old.buyer_total_cents
    or new.application_fee_cents is distinct from old.application_fee_cents
    or new.processing_fee_estimate_cents is distinct from old.processing_fee_estimate_cents
    or new.payout_fee_estimate_cents is distinct from old.payout_fee_estimate_cents
    or new.tax_fee_estimate_cents is distinct from old.tax_fee_estimate_cents
    or new.stripe_fee_cents is distinct from old.stripe_fee_cents
    or new.seller_amount_cents is distinct from old.seller_amount_cents
    or new.pricing is distinct from old.pricing
    or new.priced_at is distinct from old.priced_at
  ) then
    raise exception 'order pricing can''t be changed directly' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists transactions_guard_pricing on public.transactions;
create trigger transactions_guard_pricing
  before update on public.transactions
  for each row execute function public._guard_transaction_pricing();

-- ── Price an order ─────────────────────────────────────────────────────────────────────────
-- Called by the checkout edge function (ITS-148) with the service key, before it creates the
-- PaymentIntent. Re-pricing is allowed until the order is paid; after that the price is frozen.
create or replace function public._price_transaction(
  p_transaction_id uuid,
  p_shipping_cents integer default 0,
  p_tax_cents integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_txn   public.transactions;
  v_item  integer;
  v_quote jsonb;
begin
  select t.* into v_txn from public.transactions t where t.id = p_transaction_id for update;
  if not found then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  if v_txn.paid_at is not null then
    raise exception 'order is already paid; its price is final' using errcode = '22023';
  end if;

  -- offers.total_amount is numeric(10,2) but holds cents: the app writes asking_price_cents
  -- straight into it and formatPrice() divides by 100 (a $45 card is 4500.00).
  select round(o.total_amount)::integer into v_item
    from public.offers o where o.id = v_txn.offer_id;

  v_quote := public.quote_order_pricing(v_item, p_shipping_cents, p_tax_cents);

  update public.transactions set
    item_amount_cents             = (v_quote ->> 'item_cents')::integer,
    shipping_amount_cents         = (v_quote ->> 'shipping_cents')::integer,
    tax_amount_cents              = (v_quote ->> 'tax_cents')::integer,
    platform_fee_cents            = (v_quote ->> 'platform_fee_cents')::integer,
    platform_fee_base_cents       = (v_quote ->> 'platform_fee_base_cents')::integer,
    platform_fee_payer            = v_quote #>> '{settings,platform_fee_payer}',
    processing_fee_payer          = v_quote #>> '{settings,processing_fee_payer}',
    buyer_fee_cents               = (v_quote ->> 'buyer_fee_cents')::integer,
    buyer_total_cents             = (v_quote ->> 'buyer_total_cents')::integer,
    application_fee_cents         = (v_quote ->> 'application_fee_cents')::integer,
    processing_fee_estimate_cents = (v_quote ->> 'processing_fee_estimate_cents')::integer,
    payout_fee_estimate_cents     = (v_quote ->> 'payout_fee_estimate_cents')::integer,
    tax_fee_estimate_cents        = (v_quote ->> 'tax_fee_estimate_cents')::integer,
    seller_amount_cents           = (v_quote ->> 'seller_amount_cents')::integer,
    pricing                       = v_quote,
    priced_at                     = now()
  where id = p_transaction_id;

  return v_quote;
end;
$$;

revoke all on function public._price_transaction(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public._price_transaction(uuid, integer, integer) to service_role;

-- ── Admin (Retool) ─────────────────────────────────────────────────────────────────────────
create or replace function admin.pricing_settings()
returns table (key text, value jsonb, description text, updated_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform admin._require_role();
  return query
    select s.key, s.value, s.description, s.updated_at
      from public.platform_settings s
     where s.key in ('platform_fee_bps', 'platform_fee_payer', 'platform_fee_base',
                     'processing_fee_payer', 'processing_fee_bps', 'processing_fee_fixed_cents',
                     'payout_fee_bps', 'payout_fee_fixed_cents',
                     'collect_tax', 'tax_fee_bps', 'tax_fee_min_cents')
     order by s.key;
end;
$$;

-- Owner only: these change what buyers pay and sellers receive on every new order.
create or replace function admin.set_pricing_setting(p_key text, p_value jsonb, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before jsonb;
  v_text   text := p_value #>> '{}';
begin
  perform admin._require_role('owner');

  if nullif(trim(coalesce(p_reason, '')), '') is null then
    raise exception 'a reason is required' using errcode = '22023';
  end if;

  if p_key = 'platform_fee_payer' then
    if jsonb_typeof(p_value) <> 'string' or v_text not in ('seller', 'buyer') then
      raise exception 'platform_fee_payer must be "seller" or "buyer"' using errcode = '22023';
    end if;
  elsif p_key = 'platform_fee_base' then
    if jsonb_typeof(p_value) <> 'string' or v_text not in ('item', 'item_shipping', 'item_shipping_tax') then
      raise exception 'platform_fee_base must be "item", "item_shipping" or "item_shipping_tax"' using errcode = '22023';
    end if;
  elsif p_key = 'processing_fee_payer' then
    if jsonb_typeof(p_value) <> 'string' or v_text not in ('platform', 'buyer', 'seller') then
      raise exception 'processing_fee_payer must be "platform", "buyer" or "seller"' using errcode = '22023';
    end if;
  elsif p_key = 'collect_tax' then
    if jsonb_typeof(p_value) <> 'boolean' then
      raise exception 'collect_tax must be true or false' using errcode = '22023';
    end if;
  elsif p_key in ('platform_fee_bps', 'processing_fee_bps', 'payout_fee_bps', 'tax_fee_bps') then
    if jsonb_typeof(p_value) <> 'number' or v_text !~ '^\d+$' or v_text::integer > 2000 then
      raise exception '% must be a whole number of basis points from 0 to 2000 (20%%)', p_key using errcode = '22023';
    end if;
  elsif p_key in ('processing_fee_fixed_cents', 'payout_fee_fixed_cents', 'tax_fee_min_cents') then
    if jsonb_typeof(p_value) <> 'number' or v_text !~ '^\d+$' or v_text::integer > 500 then
      raise exception '% must be a whole number of cents from 0 to 500', p_key using errcode = '22023';
    end if;
  else
    raise exception 'unknown pricing setting: %', p_key using errcode = '22023';
  end if;

  select s.value into v_before from public.platform_settings s where s.key = p_key;

  insert into public.platform_settings (key, value) values (p_key, p_value)
  on conflict (key) do update set value = excluded.value;

  perform admin._audit(
    'pricing_setting.set', 'platform_setting', p_key,
    jsonb_build_object('value', v_before),
    jsonb_build_object('value', p_value, 'reason', trim(p_reason))
  );
end;
$$;

-- One row per priced order in the period, newest first.
drop function if exists admin.fee_ledger(timestamptz, timestamptz, integer);
create or replace function admin.fee_ledger(
  p_from timestamptz default now() - interval '30 days',
  p_to timestamptz default now(),
  p_limit integer default 200
)
returns table (
  transaction_id uuid,
  offer_id uuid,
  status text,
  paid_at timestamptz,
  item_cents integer,
  shipping_cents integer,
  tax_cents integer,
  buyer_total_cents integer,
  buyer_fee_cents integer,
  platform_fee_cents integer,
  platform_fee_payer text,
  processing_fee_payer text,
  seller_amount_cents integer,
  application_fee_cents integer,
  stripe_fee_cents integer,
  processing_fee_estimate_cents integer,
  payout_fee_estimate_cents integer,
  tax_fee_estimate_cents integer,
  platform_net_cents integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform admin._require_role();
  return query
    select t.id, t.offer_id, t.status, t.paid_at,
           t.item_amount_cents, t.shipping_amount_cents, t.tax_amount_cents,
           t.buyer_total_cents, t.buyer_fee_cents, t.platform_fee_cents,
           t.platform_fee_payer, t.processing_fee_payer,
           t.seller_amount_cents, t.application_fee_cents, t.stripe_fee_cents,
           t.processing_fee_estimate_cents, t.payout_fee_estimate_cents, t.tax_fee_estimate_cents,
           t.application_fee_cents - coalesce(t.tax_amount_cents, 0)
             - coalesce(t.stripe_fee_cents, t.processing_fee_estimate_cents, 0)
             - coalesce(t.payout_fee_estimate_cents, 0)
             - coalesce(t.tax_fee_estimate_cents, 0)
      from public.transactions t
     where t.paid_at >= p_from and t.paid_at < p_to
     order by t.paid_at desc
     limit least(greatest(coalesce(p_limit, 200), 1), 1000);
end;
$$;

-- Paid orders in the period grouped by the fee option they were priced with, so the founders
-- can compare options. Uses Stripe's actual fee where the webhook recorded it, else the estimate.
drop function if exists admin.fee_summary(timestamptz, timestamptz);
create or replace function admin.fee_summary(
  p_from timestamptz default now() - interval '30 days',
  p_to timestamptz default now()
)
returns table (
  processing_fee_payer text,
  platform_fee_payer text,
  orders bigint,
  completed_orders bigint,
  gmv_cents bigint,
  completed_gmv_cents bigint,
  tax_cents bigint,
  buyer_fees_cents bigint,
  platform_fees_cents bigint,
  stripe_fees_cents bigint,
  payout_fees_estimate_cents bigint,
  tax_fees_estimate_cents bigint,
  platform_net_cents bigint,
  avg_net_per_order_cents numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform admin._require_role();
  return query
    with paid as (
      select t.*,
             t.application_fee_cents - coalesce(t.tax_amount_cents, 0)
               - coalesce(t.stripe_fee_cents, t.processing_fee_estimate_cents, 0)
               - coalesce(t.payout_fee_estimate_cents, 0)
               - coalesce(t.tax_fee_estimate_cents, 0) as net
        from public.transactions t
       where t.paid_at >= p_from and t.paid_at < p_to
         and t.priced_at is not null
    )
    select p.processing_fee_payer, p.platform_fee_payer,
           count(*),
           count(*) filter (where p.status = 'completed'),
           coalesce(sum(p.item_amount_cents + p.shipping_amount_cents), 0)::bigint,
           coalesce(sum(p.item_amount_cents + p.shipping_amount_cents) filter (where p.status = 'completed'), 0)::bigint,
           coalesce(sum(p.tax_amount_cents), 0)::bigint,
           coalesce(sum(p.buyer_fee_cents), 0)::bigint,
           coalesce(sum(p.platform_fee_cents), 0)::bigint,
           coalesce(sum(coalesce(p.stripe_fee_cents, p.processing_fee_estimate_cents)), 0)::bigint,
           coalesce(sum(p.payout_fee_estimate_cents), 0)::bigint,
           coalesce(sum(p.tax_fee_estimate_cents), 0)::bigint,
           coalesce(sum(p.net), 0)::bigint,
           round(avg(p.net), 1)
      from paid p
     group by p.processing_fee_payer, p.platform_fee_payer
     order by count(*) desc;
end;
$$;

revoke all on function admin.pricing_settings() from public, anon;
revoke all on function admin.set_pricing_setting(text, jsonb, text) from public, anon;
revoke all on function admin.fee_ledger(timestamptz, timestamptz, integer) from public, anon;
revoke all on function admin.fee_summary(timestamptz, timestamptz) from public, anon;
grant execute on function admin.pricing_settings() to authenticated;
grant execute on function admin.set_pricing_setting(text, jsonb, text) to authenticated;
grant execute on function admin.fee_ledger(timestamptz, timestamptz, integer) to authenticated;
grant execute on function admin.fee_summary(timestamptz, timestamptz) to authenticated;
