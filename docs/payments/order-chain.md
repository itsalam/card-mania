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

`auto_confirm_at` is when an open order completes without anyone confirming it. The job that acts on it is ITS-223.

- On ship: `shipped_at + delivery_allowance_days + resolution_window_days`. An order nobody marks delivered still completes.
- On deliver: `delivered_at + resolution_window_days`.
- Confirming or disputing clears it.

Both lengths are stored in `public.platform_settings` (read with `platform_setting_int`). Change them with SQL; no app release is needed.

| Key                       | Value | Note                                             |
| ------------------------- | ----- | ------------------------------------------------ |
| `resolution_window_days`  | 3     | Placeholder until the founders decide (ITS-207). |
| `delivery_allowance_days` | 14    |                                                  |

The whole chain has to fit inside Stripe's 90-day manual-payout limit (see `payouts.md`).

## Still to come

- **ITS-223:** auto-confirm job, plus payout release when an order completes.
- **ITS-224:** notifications for delivered and auto-confirm, and tracking details in the shipped notification.
- **ITS-225 / ITS-226:** native and web UI (ship sheet, tracking link, Delivered step in the timeline).
- **ITS-148:** `paid` status, once there is a payment step.
