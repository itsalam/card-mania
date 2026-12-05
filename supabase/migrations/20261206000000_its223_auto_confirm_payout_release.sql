-- ITS-223 (part of ITS-152): orders complete on their own when the resolution window ends, and
-- completed orders release the seller's held funds.
--
-- Auto-confirm (pg_cron, every 15 min): auto_confirm_due_transactions() completes shipped and
-- delivered orders whose auto_confirm_at (ITS-227) has passed. It does exactly what a buyer's
-- confirmation does (status, offer, ownership transfer) and records completed_by = 'auto'.
-- Disputed orders have no deadline, so they are never picked.
--
-- Payout release (pg_cron, every 15 min): when a completed order still has payout_status =
-- 'held', the cron calls stripe-payout-release in batch mode. The function claims due orders
-- with claim_due_payout_releases() and records each try with record_payout_release_attempt(),
-- which also sets when to retry (funds still settling, seller not ready, Stripe errors).
-- payout_release_attempts is the ledger: cron.job_run_details says `succeeded` even when the
-- HTTP call fails, so this table is where to look.
--
-- Until ITS-148 adds payments every order has payout_status = 'none', so nothing is released
-- yet; the cron only calls the function when something is due.

-- ── Columns and ledger ─────────────────────────────────────────────────────────────────────
alter table public.transactions
  add column if not exists completed_by text check (completed_by is null or completed_by in ('buyer', 'auto')),
  -- Next release attempt is due at this time; null means as soon as the order is completed.
  add column if not exists payout_release_after timestamptz;

update public.transactions set completed_by = 'buyer' where status = 'completed' and completed_by is null;

create index if not exists transactions_payout_release_due_idx
  on public.transactions (payout_release_after) where status = 'completed' and payout_status = 'held';

create table if not exists public.payout_release_attempts (
  id bigint generated always as identity primary key,
  transaction_id uuid not null references public.transactions (id) on delete cascade,
  attempted_at timestamptz not null default now(),
  -- released | already_released | not_held | seller_not_ready | funds_not_available | error
  outcome text not null,
  detail jsonb,
  retry_after timestamptz
);

create index if not exists payout_release_attempts_tx_idx
  on public.payout_release_attempts (transaction_id, attempted_at desc);

alter table public.payout_release_attempts enable row level security;
revoke all on public.payout_release_attempts from anon, authenticated;

-- ── Completion ─────────────────────────────────────────────────────────────────────────────

-- Completes a locked, open transaction: status, offer, ownership transfer. Shared by the buyer's
-- confirmation and auto-confirm so both do the same thing.
create or replace function public._complete_transaction(p_tx_id uuid, p_by text)
returns public.transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx public.transactions;
begin
  update public.transactions
     set status = 'completed', completed_at = now(), completed_by = p_by, auto_confirm_at = null
   where id = p_tx_id
  returning * into v_tx;
  update public.offers set status = 'completed' where id = v_tx.offer_id;
  perform public._transfer_transaction_items(v_tx.id);
  select * into v_tx from public.transactions where id = v_tx.id;
  return v_tx;
end;
$$;

revoke all on function public._complete_transaction(uuid, text) from public, anon, authenticated;

-- Replaces 20261205000000: same checks, shared completion.
create or replace function public.confirm_transaction_receipt(p_offer_id uuid)
returns public.transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx public.transactions;
begin
  v_tx := public._lock_transaction_for_transition(p_offer_id, 'buyer', array['shipped', 'delivered'], 'confirm receipt of');
  return public._complete_transaction(v_tx.id, 'buyer');
end;
$$;

-- Completes every open order past its deadline. Rows another session holds (a buyer confirming
-- or disputing right now) are skipped and picked up next run. Returns how many it completed.
create or replace function public.auto_confirm_due_transactions(p_limit integer default 200)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  for v_id in
    select t.id from public.transactions t
     where t.status in ('shipped', 'delivered')
       and t.auto_confirm_at <= now()
     order by t.auto_confirm_at
     limit p_limit
     for update skip locked
  loop
    perform public._complete_transaction(v_id, 'auto');
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.auto_confirm_due_transactions(integer) from public, anon, authenticated;
grant execute on function public.auto_confirm_due_transactions(integer) to service_role;

-- ── Payout release queue ───────────────────────────────────────────────────────────────────

-- Completed orders whose held funds are due for a release attempt. Pushes each one's next
-- attempt 10 minutes out first, so an overlapping run doesn't pick the same order; the attempt's
-- own result then sets the real retry time.
create or replace function public.claim_due_payout_releases(p_limit integer default 50)
returns setof uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with due as (
    select t.id from public.transactions t
     where t.status = 'completed'
       and t.payout_status = 'held'
       and coalesce(t.payout_release_after, '-infinity') <= now()
     order by t.completed_at
     limit p_limit
     for update skip locked
  )
  update public.transactions t
     set payout_release_after = now() + interval '10 minutes'
    from due
   where t.id = due.id
  returning t.id;
end;
$$;

-- Records one release attempt and schedules the next (null retry: none needed).
create or replace function public.record_payout_release_attempt(
  p_transaction_id uuid,
  p_outcome text,
  p_detail jsonb default null,
  p_retry_after timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.payout_release_attempts (transaction_id, outcome, detail, retry_after)
  values (p_transaction_id, p_outcome, p_detail, p_retry_after);

  update public.transactions
     set payout_release_after = p_retry_after
   where id = p_transaction_id;
end;
$$;

revoke all on function public.claim_due_payout_releases(integer) from public, anon, authenticated;
revoke all on function public.record_payout_release_attempt(uuid, text, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.claim_due_payout_releases(integer) to service_role;
grant execute on function public.record_payout_release_attempt(uuid, text, jsonb, timestamptz) to service_role;

-- ── Admin visibility ───────────────────────────────────────────────────────────────────────
-- Completed orders whose funds are still held after at least one release attempt, with the
-- latest outcome. For Retool (admin console, ITS-114/116).
create or replace function admin.payout_releases_pending()
returns table (
  transaction_id uuid,
  seller_id uuid,
  completed_at timestamptz,
  attempts bigint,
  last_outcome text,
  last_detail jsonb,
  next_attempt_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform admin._require_role();

  return query
  select t.id, o.seller_id, t.completed_at,
         (select count(*) from public.payout_release_attempts a where a.transaction_id = t.id),
         last.outcome, last.detail, t.payout_release_after
    from public.transactions t
    join public.offers o on o.id = t.offer_id
    join lateral (
      select a.outcome, a.detail from public.payout_release_attempts a
       where a.transaction_id = t.id
       order by a.attempted_at desc limit 1
    ) last on true
   where t.status = 'completed' and t.payout_status = 'held'
   order by t.completed_at;
end;
$$;

revoke all on function admin.payout_releases_pending() from public, anon;
grant execute on function admin.payout_releases_pending() to authenticated;

-- ── Schedule ───────────────────────────────────────────────────────────────────────────────
select cron.unschedule(jobname) from cron.job
 where jobname in ('order-auto-confirm', 'payout-release');

select cron.schedule(
  'order-auto-confirm',
  '*/15 * * * *',
  $$ select public.auto_confirm_due_transactions(); $$
);

-- Same Vault-secret contract as push-dispatch (edge_token must be a service key; on staging the
-- sb_secret_… key). Only calls the function when a release is due.
select cron.schedule(
  'payout-release',
  '7,22,37,52 * * * *',
  $$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
               || '/functions/v1/stripe-payout-release',
    body    := '{}'::jsonb,
    headers := jsonb_build_object(
      'content-type',  'application/json',
      'authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'edge_token'),
      'apikey',        (select decrypted_secret from vault.decrypted_secrets where name = 'edge_token'),
      'x-internal',    '1'
    )
  ) as request_id
  where exists (
    select 1 from public.transactions t
     where t.status = 'completed'
       and t.payout_status = 'held'
       and coalesce(t.payout_release_after, '-infinity') <= now()
  );
  $$
);
