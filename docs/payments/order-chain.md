# Order chain (ITS-152)

A sale's `transactions` row moves through these statuses. Every change goes through an RPC that checks who is calling and what the current status is. The client never writes the table directly.

```
pending ──ship──► shipped ──deliver──► delivered ──confirm / auto-confirm──► completed
   │                 │                     │
   └─────────────────┴──── dispute ────────┴──► disputed
```

| RPC                                                              | Who                                                       | From                              | To          |
| ---------------------------------------------------------------- | --------------------------------------------------------- | --------------------------------- | ----------- |
| `mark_transaction_shipped(offer_id, carrier?, tracking_number?)` | seller                                                    | `pending`                         | `shipped`   |
| `mark_transaction_delivered(offer_id)`                           | buyer, or the seller when the order has a tracking number | `shipped`                         | `delivered` |
| `confirm_transaction_receipt(offer_id)`                          | buyer                                                     | `shipped`, `delivered`            | `completed` |
| `dispute_transaction(offer_id)`                                  | either party                                              | `pending`, `shipped`, `delivered` | `disputed`  |

Migration: `supabase/migrations/20261205000000_its227_order_tracking.sql`. Tests: `supabase/tests/order_tracking.sql`.

## Shipping and tracking

- **Carriers:** `canada_post`, `ups`, `purolator`, `fedex`, `dhl` and `other`. The RPC builds `tracking_url` for every carrier except `other`.
- **Tracking numbers:** spaces and dashes are removed and the result is upper-cased. It must then be 6–40 letters or digits.
- **Tracking is optional,** because cards often ship as untracked lettermail. Without it, only the buyer can mark the order delivered.

## Auto-confirm deadline

`auto_confirm_at` is when an open order completes without anyone confirming it.

- On ship: `shipped_at + delivery_allowance_days + resolution_window_days`. An order nobody marks delivered still completes.
- On deliver: `delivered_at + resolution_window_days`.
- Confirming or disputing clears it.

Both lengths are stored in `public.platform_settings` (read with `platform_setting_int`). Change them with SQL; no app release is needed.

| Key                       | Value | Note                                                           |
| ------------------------- | ----- | -------------------------------------------------------------- |
| `resolution_window_days`  | 3     | Placeholder; the founders are deciding it (Basecamp, ITS-207). |
| `delivery_allowance_days` | 14    |                                                                |

The whole chain has to fit inside Stripe's 90-day manual-payout limit (see `payouts.md`).

## Completion and payout release (ITS-223)

Migration: `20261206000000_its223_auto_confirm_payout_release.sql`. Tests: `supabase/tests/auto_confirm_payout_release.sql` and `supabase/functions/stripe-payout-release/release.test.ts`.

- **Auto-confirm:** the `order-auto-confirm` pg_cron job runs every 15 minutes and calls `auto_confirm_due_transactions()`. That completes every `shipped` or `delivered` order past `auto_confirm_at`, the same way a buyer's confirmation does: offer completed and cards moved to the buyer. Disputed orders have no deadline, so they are never picked. Rows that a buyer is confirming or disputing at that moment are skipped and picked up on the next run.
- **`completed_by`:** records who completed the order, `buyer` or `auto`.
- **Payout release:** once an order is `completed` and its funds are `held`, the `payout-release` pg_cron job (every 15 minutes, only when something is due) calls `stripe-payout-release` in batch mode. The function claims due orders and tries each. It records every try in `payout_release_attempts` and sets `transactions.payout_release_after` for the next one:

  | Outcome                                       | Next try                                      |
  | --------------------------------------------- | --------------------------------------------- |
  | `released`, `already_released`, `not_held`    | none                                          |
  | `funds_not_available` (charge still settling) | 12 hours                                      |
  | `seller_not_ready` (payouts not active)       | 24 hours                                      |
  | `error` (Stripe or database)                  | 15 minutes, doubling each try, up to 24 hours |

- **Where to look when payouts stall:** `payout_release_attempts`, or `admin.payout_releases_pending()` in Retool. `cron.job_run_details` reports `succeeded` even when the HTTP call fails.
- **Payments (ITS-148):** a paid order has `payout_status = 'held'` (see [checkout.md](./checkout.md)). Orders from before payments, or accepted while `require_payment` is off, stay `none`, so nothing is released for them.

## Notifications (ITS-224)

Migration: `20261207000000_its224_order_notifications.sql`. Tests: `supabase/tests/order_notifications.sql`.

The `transactions_notify` trigger (`notify_transaction_parties()`) writes an in-app notification on each status change. Every notification is also queued for push by `push-dispatch`, subject to the user's push preferences. All of them open the order (`/transactions/<offer_id>`).

| Event                  | Type                                | To                           | Notes                                                                                                                          |
| ---------------------- | ----------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Shipped                | `transaction_shipped`               | buyer                        | Carrier and tracking number in the body; `carrier`, `tracking_number`, `tracking_url` in the payload. Untracked orders say so. |
| Delivered              | `transaction_delivered`             | the party who didn't mark it | Gives the auto-confirm date in the recipient's time zone (`user_profile.timezone`, else UTC).                                  |
| Buyer confirms receipt | `transaction_completed`             | seller                       | Unchanged.                                                                                                                     |
| Auto-confirmed         | `transaction_auto_confirmed`        | both                         | Uses `completed_by = 'auto'`.                                                                                                  |
| Disputed               | `transaction_disputed`              | both                         | Unchanged.                                                                                                                     |
| Deadline approaching   | `transaction_auto_confirm_reminder` | buyer                        | Sent by cron, see below.                                                                                                       |

**Reminder.** The `order-auto-confirm-reminder` pg_cron job runs every 15 minutes and calls `send_auto_confirm_reminders()`. It reminds the buyer when an open order's `auto_confirm_at` is within `auto_confirm_reminder_hours` (platform setting, default 48). `transactions.auto_confirm_reminded_for` stores the deadline that was reminded about, so each deadline gets one reminder. When the deadline moves (marking an order delivered shortens it), the new deadline gets its own reminder.

## App UI (ITS-225, ITS-226)

Native (`features/transactions/`) and web (`features/web/WebTransactionDetailPage.tsx`) show the same chain: a four-step timeline (Accepted, Shipped, Delivered, Completed), the tracking row with a Track package link, the auto-confirm notice, and the actions from `getTransactionActions` (`features/transactions/actions.ts`). The ship form (`ShipForm` in `shipment.tsx`) is a bottom sheet on native (`ShipSheet`) and a centred dialog on web (`ShipDialog`). Open orders in the transaction list show the date they complete on their own.

## Still to come

- **ITS-148:** `paid` status, once there is a payment step.
