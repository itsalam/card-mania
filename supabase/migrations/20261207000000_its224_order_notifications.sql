-- Order chain notifications (ITS-224, part of ITS-152).
--
--   shipped                 → buyer:  carrier + tracking number (or "no tracking")
--   delivered               → the other party from whoever marked it (buyer marks → seller;
--                             seller marks a tracked order → buyer), with the auto-confirm date
--   completed by the buyer  → seller (unchanged)
--   completed automatically → both:   transaction_auto_confirmed
--   disputed                → both    (unchanged)
--   auto-confirm reminder   → buyer, `auto_confirm_reminder_hours` (48) before auto_confirm_at,
--                             sent by cron; once per deadline
--
-- Push needs nothing extra: every notifications insert is queued for push-dispatch
-- (20261106000000_push_notifications.sql).

-- ── Settings & bookkeeping ──────────────────────────────────────────────────────────────────

insert into public.platform_settings (key, value, description)
values ('auto_confirm_reminder_hours', '48',
        'Hours before auto_confirm_at that the buyer is reminded the order will complete on its own (ITS-224).')
on conflict (key) do nothing;

-- The deadline the buyer was last reminded about. auto_confirm_at moves (marking delivered
-- shortens it), and a moved deadline earns its own reminder.
alter table public.transactions
  add column if not exists auto_confirm_reminded_for timestamptz;

-- ── Helpers ─────────────────────────────────────────────────────────────────────────────────

-- "Dec 7" in the user's own time zone (user_profile.timezone), UTC when unset or unknown.
create or replace function public._user_short_date(p_user_id uuid, p_ts timestamptz)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select to_char(p_ts at time zone coalesce(
           (select up.timezone from public.user_profile up
             where up.user_id = p_user_id
               and exists (select 1 from pg_catalog.pg_timezone_names z where z.name = up.timezone)),
           'UTC'),
         'Mon FMDD');
$$;

revoke all on function public._user_short_date(uuid, timestamptz) from public, anon, authenticated;

create or replace function public._notify_transaction(
  p_user_id uuid, p_type text, p_priority text, p_title text, p_body text,
  p_tx public.transactions, p_extra jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, type, category, priority, title, body, action_url, payload)
  values (p_user_id, p_type, 'transaction', p_priority, p_title, p_body,
          '/transactions/' || p_tx.offer_id,
          jsonb_build_object('offer_id', p_tx.offer_id, 'transaction_id', p_tx.id) || p_extra);
$$;

revoke all on function public._notify_transaction(uuid, text, text, text, text, public.transactions, jsonb)
  from public, anon, authenticated;

-- ── Status-change trigger ───────────────────────────────────────────────────────────────────

-- Replaces 20260508000001.
create or replace function public.notify_transaction_parties()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_buyer_id  uuid;
  v_seller_id uuid;
  v_carrier   text;
  v_body      text;
begin
  if old.status is not distinct from new.status then
    return new;
  end if;

  select o.buyer_id, o.seller_id into v_buyer_id, v_seller_id
    from public.offers o where o.id = new.offer_id;

  case new.status
    when 'shipped' then
      v_carrier := case new.carrier
        when 'canada_post' then 'Canada Post'
        when 'ups'         then 'UPS'
        when 'purolator'   then 'Purolator'
        when 'fedex'       then 'FedEx'
        when 'dhl'         then 'DHL'
        else null
      end;
      v_body := case
        when new.tracking_number is not null then
          coalesce(v_carrier, 'Tracking') || ' · Tracking # ' || new.tracking_number || '. Follow it from the order.'
        when v_carrier is not null then
          'Shipped with ' || v_carrier || ', without tracking. Mark it delivered when it arrives.'
        else
          'Shipped without tracking. Mark it delivered when it arrives.'
      end;
      perform public._notify_transaction(v_buyer_id, 'transaction_shipped', 'high',
        'Your order shipped', v_body, new,
        jsonb_build_object('carrier', new.carrier, 'tracking_number', new.tracking_number,
                           'tracking_url', new.tracking_url));

    when 'delivered' then
      -- Whoever marked it already knows; tell the other party.
      if auth.uid() is not distinct from v_seller_id then
        perform public._notify_transaction(v_buyer_id, 'transaction_delivered', 'high',
          'Your order was delivered',
          'Check the cards, then confirm receipt. It completes automatically on '
            || public._user_short_date(v_buyer_id, new.auto_confirm_at) || '.',
          new, jsonb_build_object('auto_confirm_at', new.auto_confirm_at));
      else
        perform public._notify_transaction(v_seller_id, 'transaction_delivered', 'normal',
          'The buyer received the order',
          'They''re checking the cards. It completes automatically on '
            || public._user_short_date(v_seller_id, new.auto_confirm_at) || ' unless they raise a problem.',
          new, jsonb_build_object('auto_confirm_at', new.auto_confirm_at));
      end if;

    when 'completed' then
      if new.completed_by = 'auto' then
        perform public._notify_transaction(v_buyer_id, 'transaction_auto_confirmed', 'normal',
          'Order complete',
          'The confirmation window ended, so your order completed and the cards are in your Vault.',
          new);
        perform public._notify_transaction(v_seller_id, 'transaction_auto_confirmed', 'normal',
          'Order complete',
          'The confirmation window ended with no problems raised, so the order is complete.',
          new);
      else
        perform public._notify_transaction(v_seller_id, 'transaction_completed', 'high',
          'Deal Complete!', 'The buyer confirmed receipt. The deal is done.', new);
      end if;

    when 'disputed' then
      perform public._notify_transaction(v_buyer_id, 'transaction_disputed', 'urgent',
        'Dispute Opened', 'A dispute has been opened on this transaction.', new);
      perform public._notify_transaction(v_seller_id, 'transaction_disputed', 'urgent',
        'Dispute Opened', 'A dispute has been opened on this transaction.', new);

    else
      null;
  end case;

  return new;
end;
$$;

-- ── Auto-confirm reminder ───────────────────────────────────────────────────────────────────

-- Reminds buyers whose open order completes within the reminder lead time and who haven't been
-- reminded about this deadline yet. Locked rows (a buyer acting right now) are skipped and
-- picked up next run. Returns how many it sent.
create or replace function public.send_auto_confirm_reminders(p_limit integer default 200)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx    public.transactions;
  v_buyer uuid;
  v_count integer := 0;
begin
  for v_tx in
    select t.* from public.transactions t
     where t.status in ('shipped', 'delivered')
       and t.auto_confirm_at > now()
       and t.auto_confirm_at <= now() + make_interval(hours =>
             public.platform_setting_int('auto_confirm_reminder_hours', 48))
       and t.auto_confirm_reminded_for is distinct from t.auto_confirm_at
     order by t.auto_confirm_at
     limit p_limit
     for update skip locked
  loop
    select o.buyer_id into v_buyer from public.offers o where o.id = v_tx.offer_id;
    perform public._notify_transaction(v_buyer, 'transaction_auto_confirm_reminder', 'high',
      'Confirm your order',
      'It completes automatically on ' || public._user_short_date(v_buyer, v_tx.auto_confirm_at)
        || '. Confirm receipt once you''ve checked the cards, or open a dispute if something''s wrong.',
      v_tx, jsonb_build_object('auto_confirm_at', v_tx.auto_confirm_at));
    update public.transactions set auto_confirm_reminded_for = v_tx.auto_confirm_at where id = v_tx.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.send_auto_confirm_reminders(integer) from public, anon, authenticated;
grant execute on function public.send_auto_confirm_reminders(integer) to service_role;

select cron.schedule(
  'order-auto-confirm-reminder',
  '*/15 * * * *',
  $$ select public.send_auto_confirm_reminders(); $$
);
