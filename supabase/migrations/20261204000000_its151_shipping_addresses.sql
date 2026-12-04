-- ITS-151: saved shipping addresses (Canada only at beta).
--
-- Replaces the single user_profile.shipping_address. That column was readable by every signed-in
-- user (user_profile_public_read is `using (true)`), so home addresses were exposed through the
-- API. Addresses now live in an owner-only table; the old column is emptied, and writes to it
-- from older app builds are moved into the new table instead of being stored.
--
-- Rules, enforced here rather than in the app:
--   * Canada only: country 'CA', a province/territory code, a valid postal code (stored "A1A 1A1").
--   * At most one default per user. The first address becomes the default; choosing another
--     default clears the old one; deleting the default promotes the most recent remaining one.
--     A default can't be unset directly, only replaced.
--   * At most 10 addresses per user.
--
-- Transactions keep a copy of the address (transactions.buyer_shipping_address), so editing or
-- deleting a saved address never changes an order. set_transaction_shipping_address_from_saved()
-- writes that copy from a saved address the buyer owns.

-- ── table ────────────────────────────────────────────────────────────────────

create table public.shipping_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text check (char_length(label) <= 40),
  recipient_name text not null check (char_length(recipient_name) between 1 and 100),
  line1 text not null check (char_length(line1) between 1 and 200),
  line2 text check (char_length(line2) <= 200),
  city text not null check (char_length(city) between 1 and 100),
  province text not null check (
    province in ('AB','BC','MB','NB','NL','NS','NT','NU','ON','PE','QC','SK','YT')
  ),
  postal_code text not null check (postal_code ~ '^[ABCEGHJ-NPRSTVXY][0-9][ABCEGHJ-NPRSTV-Z] [0-9][ABCEGHJ-NPRSTV-Z][0-9]$'),
  country text not null default 'CA' check (country = 'CA'),
  phone text check (char_length(phone) <= 30),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.shipping_addresses is
  'ITS-151: a user''s saved shipping addresses (Canada only). Owner-only. Orders keep their own copy in transactions.buyer_shipping_address.';

create unique index shipping_addresses_one_default on public.shipping_addresses (user_id) where is_default;
create index shipping_addresses_user on public.shipping_addresses (user_id, created_at desc);

alter table public.shipping_addresses enable row level security;

create policy shipping_addresses_owner_select on public.shipping_addresses
  for select to authenticated using (user_id = (select auth.uid()));
create policy shipping_addresses_owner_insert on public.shipping_addresses
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy shipping_addresses_owner_update on public.shipping_addresses
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy shipping_addresses_owner_delete on public.shipping_addresses
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.shipping_addresses from anon;
grant select, insert, update, delete on public.shipping_addresses to authenticated;

-- ── normalisation and default handling ───────────────────────────────────────

create or replace function public.normalize_ca_postal_code(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p is null then null
    when char_length(regexp_replace(upper(p), '[^A-Z0-9]', '', 'g')) = 6
      then substr(regexp_replace(upper(p), '[^A-Z0-9]', '', 'g'), 1, 3) || ' ' ||
           substr(regexp_replace(upper(p), '[^A-Z0-9]', '', 'g'), 4, 3)
    else upper(btrim(p))
  end
$$;

-- Province names and codes as people type them → the two-letter code (null if unknown).
create or replace function public.ca_province_code(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case lower(btrim(regexp_replace(coalesce(p, ''), '[.\s]+', ' ', 'g')))
    when 'ab' then 'AB' when 'alberta' then 'AB'
    when 'bc' then 'BC' when 'b c' then 'BC' when 'british columbia' then 'BC'
    when 'mb' then 'MB' when 'manitoba' then 'MB'
    when 'nb' then 'NB' when 'new brunswick' then 'NB'
    when 'nl' then 'NL' when 'newfoundland and labrador' then 'NL' when 'newfoundland' then 'NL'
    when 'ns' then 'NS' when 'nova scotia' then 'NS'
    when 'nt' then 'NT' when 'northwest territories' then 'NT'
    when 'nu' then 'NU' when 'nunavut' then 'NU'
    when 'on' then 'ON' when 'ontario' then 'ON'
    when 'pe' then 'PE' when 'pei' then 'PE' when 'prince edward island' then 'PE'
    when 'qc' then 'QC' when 'quebec' then 'QC' when 'québec' then 'QC'
    when 'sk' then 'SK' when 'saskatchewan' then 'SK'
    when 'yt' then 'YT' when 'yukon' then 'YT'
    else null
  end
$$;

create or replace function public._shipping_address_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.label := nullif(btrim(new.label), '');
  new.recipient_name := btrim(new.recipient_name);
  new.line1 := btrim(new.line1);
  new.line2 := nullif(btrim(new.line2), '');
  new.city := btrim(new.city);
  new.province := coalesce(public.ca_province_code(new.province), upper(btrim(new.province)));
  new.postal_code := public.normalize_ca_postal_code(new.postal_code);
  new.country := upper(btrim(coalesce(new.country, 'CA')));
  new.phone := nullif(btrim(new.phone), '');

  if tg_op = 'INSERT' then
    if (select count(*) from public.shipping_addresses where user_id = new.user_id) >= 10 then
      raise exception 'You can save up to 10 addresses' using errcode = '22023';
    end if;
    -- The first address is the default.
    if not exists (select 1 from public.shipping_addresses where user_id = new.user_id) then
      new.is_default := true;
    end if;
  else
    new.user_id := old.user_id; -- addresses can't move between users
    -- A default is replaced, never just unset. pg_trigger_depth() > 1 is the swap below
    -- clearing the old default, which is allowed.
    if old.is_default and not new.is_default and pg_trigger_depth() = 1 then
      new.is_default := true;
    end if;
  end if;

  if new.is_default and (tg_op = 'INSERT' or not old.is_default) then
    update public.shipping_addresses
       set is_default = false
     where user_id = new.user_id and is_default and id <> new.id;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create trigger shipping_addresses_before_write
  before insert or update on public.shipping_addresses
  for each row execute function public._shipping_address_before_write();

create or replace function public._shipping_address_after_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_default then
    update public.shipping_addresses
       set is_default = true
     where id = (
       select id from public.shipping_addresses
        where user_id = old.user_id
        order by created_at desc, id
        limit 1
     );
  end if;
  return null;
end;
$$;

create trigger shipping_addresses_after_delete
  after delete on public.shipping_addresses
  for each row execute function public._shipping_address_after_delete();

-- ── legacy user_profile.shipping_address ─────────────────────────────────────

-- Copies a legacy address object ({street, apt, city, state, postal_code, country}) into the
-- user's saved addresses. Returns false when it isn't a valid Canadian address or is already
-- saved. Never raises.
create or replace function public._import_legacy_shipping_address(
  p_user_id uuid,
  p_address jsonb,
  p_name text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_country text := lower(btrim(coalesce(p_address->>'country', '')));
  v_postal text := public.normalize_ca_postal_code(p_address->>'postal_code');
begin
  if p_address is null or jsonb_typeof(p_address) <> 'object'
     or v_country not in ('', 'ca', 'can', 'canada')
     or public.ca_province_code(p_address->>'state') is null
     or exists (
       select 1 from public.shipping_addresses
        where user_id = p_user_id
          and lower(line1) = lower(btrim(p_address->>'street'))
          and postal_code = v_postal
     ) then
    return false;
  end if;

  insert into public.shipping_addresses (user_id, recipient_name, line1, line2, city, province, postal_code)
  values (
    p_user_id,
    coalesce(nullif(btrim(p_name), ''), 'Me'),
    p_address->>'street',
    p_address->>'apt',
    p_address->>'city',
    p_address->>'state',
    v_postal
  );
  return true;
exception when others then
  return false;
end;
$$;

revoke all on function public._import_legacy_shipping_address(uuid, jsonb, text) from public, anon, authenticated;

-- Older app builds still write user_profile.shipping_address. Move it into the saved addresses
-- and store nothing in the publicly readable column.
create or replace function public._user_profile_divert_shipping_address()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.shipping_address is not null then
    perform public._import_legacy_shipping_address(
      new.user_id, new.shipping_address, coalesce(new.display_name, new.username)
    );
    new.shipping_address := null;
  end if;
  return new;
end;
$$;

create trigger user_profile_divert_shipping_address
  before insert or update of shipping_address on public.user_profile
  for each row execute function public._user_profile_divert_shipping_address();

-- Backfill, then empty the column.
select public._import_legacy_shipping_address(user_id, shipping_address, coalesce(display_name, username))
  from public.user_profile
 where shipping_address is not null;

update public.user_profile set shipping_address = null where shipping_address is not null;

comment on column public.user_profile.shipping_address is
  'Deprecated (ITS-151): always null. Writes are moved into public.shipping_addresses. Kept so older app builds that send it don''t fail; drop once they are gone.';

-- ── order copy from a saved address ──────────────────────────────────────────

-- The copy keeps the legacy keys (street/apt/city/state/postal_code/country) that existing
-- screens read, plus the recipient name and phone a carrier needs.
create or replace function public.shipping_address_snapshot(a public.shipping_addresses)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'name', a.recipient_name,
    'street', a.line1,
    'apt', a.line2,
    'city', a.city,
    'state', a.province,
    'postal_code', a.postal_code,
    'country', 'Canada',
    'phone', a.phone,
    'address_id', a.id
  ))
$$;

create or replace function public.set_transaction_shipping_address_from_saved(
  p_offer_id uuid,
  p_address_id uuid
)
returns public.transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_addr public.shipping_addresses;
  v_tx public.transactions;
begin
  perform public._lock_transaction_for_transition(p_offer_id, 'buyer', array['pending'], 'change the shipping address of');

  select * into v_addr from public.shipping_addresses
   where id = p_address_id and user_id = auth.uid();
  if not found then
    raise exception 'Address not found' using errcode = 'P0002';
  end if;

  update public.transactions
     set buyer_shipping_address = public.shipping_address_snapshot(v_addr)
   where offer_id = p_offer_id
  returning * into v_tx;
  return v_tx;
end;
$$;

revoke all on function public.set_transaction_shipping_address_from_saved(uuid, uuid) from public, anon;
grant execute on function public.set_transaction_shipping_address_from_saved(uuid, uuid) to authenticated;
