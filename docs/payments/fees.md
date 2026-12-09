# Fees and the per-order fee ledger (ITS-150)

The founders want to experiment with who pays Stripe's costs while they learn the margins (ITS-207, Dec 8 2026). So no fee rule is hard-coded. Every input is a `platform_settings` key that an owner can change from Retool, with no app release. Each order stores the quote it was priced with, so the options can be compared afterwards.

Migration: `supabase/migrations/20261221000000_its150_platform_fee_ledger.sql`. Tests: `supabase/tests/platform_fee_ledger.sql`.

## Settings

| Key                          | Default      | Meaning                                                                                                                                                            |
| ---------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `platform_fee_bps`           | `150`        | Platform fee in basis points (1.5%).                                                                                                                               |
| `platform_fee_payer`         | `"seller"`   | `seller`: taken from the payout. `buyer`: added to the buyer's total.                                                                                              |
| `platform_fee_base`          | `"item"`     | What the fee is a share of: `item`, `item_shipping` or `item_shipping_tax`. Still an open founder question.                                                        |
| `processing_fee_payer`       | `"platform"` | Who covers Stripe's processing and payout costs. `platform`: absorbed. `buyer`: a service fee on the buyer's total. `seller`: taken from the payout. Experimental. |
| `processing_fee_bps`         | `290`        | Stripe card processing, percent part (domestic card, CAD).                                                                                                         |
| `processing_fee_fixed_cents` | `30`         | Stripe card processing, fixed part.                                                                                                                                |
| `payout_fee_bps`             | `25`         | Stripe Connect payout, percent part.                                                                                                                               |
| `payout_fee_fixed_cents`     | `25`         | Stripe Connect payout, fixed part.                                                                                                                                 |
| `collect_tax`                | `true`       | Collect sales tax at checkout with Stripe Tax (ITS-148). Decided: yes at beta.                                                                                     |
| `tax_fee_bps`                | `50`         | Stripe Tax fee, percent part (0.5%), charged only when tax is collected.                                                                                           |
| `tax_fee_min_cents`          | `50`         | Stripe Tax fee, minimum per order.                                                                                                                                 |

Stripe Tax's fee is estimated on the item and tax and counted with Stripe's other costs, so whoever covers processing covers it too.

The defaults are today's model: the seller pays the 1.5% and the platform absorbs Stripe's costs. A setting with an unknown value falls back to its default instead of failing a checkout.

## How an order is priced

A sale is a Stripe destination charge (ITS-148):

- **charge** (`buyer_total_cents`) = item + shipping + tax + the buyer's fees
- **seller_amount** = item + shipping − the seller's fees. This is what's transferred to the seller.
- **application_fee** = charge − seller_amount. This is what the platform keeps (Stripe `application_fee_amount`).
- **platform_net** = application_fee − tax − Stripe processing − payout fee

Tax goes to the platform, not the seller, because the platform collects and remits it as the marketplace operator.

When the buyer covers processing, the charge is grossed up. Stripe takes its percentage of the whole charge, including the service fee, so the charge is the smallest amount that still covers the processing and payout costs after Stripe's cut.

A $100 item, no shipping or tax, before the Stripe Tax fee (which takes another $0.50 from whoever covers processing):

| Option                       | Buyer pays | Seller gets | Platform nets (est.) |
| ---------------------------- | ---------- | ----------- | -------------------- |
| Platform absorbs (default)   | $100.00    | $98.50      | −$2.20               |
| Buyer pays processing        | $103.82    | $98.50      | $1.51                |
| Seller pays processing       | $100.00    | $94.81      | $1.50                |
| Buyer pays the 1.5% (absorb) | $101.50    | $100.00     | −$2.24               |

## Functions

| Function                                                        | Who              | Does                                                                                                                                                                                                                   |
| --------------------------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `quote_order_pricing(item_cents, shipping_cents, tax_cents)`    | signed-in users  | Returns the full breakdown as JSON, including the settings used. The app uses it to show totals.                                                                                                                       |
| `_price_transaction(transaction_id, shipping_cents, tax_cents)` | service key only | Prices an order from its offer total and stores the result on the `transactions` row. The checkout calls it before creating the PaymentIntent. It can re-price until the order is paid; after that the price is final. |

## Ledger columns on `transactions`

`item_amount_cents`, `shipping_amount_cents`, `tax_amount_cents`, `platform_fee_cents`, `platform_fee_base_cents`, `platform_fee_payer`, `processing_fee_payer`, `buyer_fee_cents`, `buyer_total_cents`, `application_fee_cents`, `processing_fee_estimate_cents`, `payout_fee_estimate_cents`, `tax_fee_estimate_cents`, `seller_amount_cents`, `pricing` (the whole quote) and `priced_at`.

`stripe_fee_cents` is Stripe's **actual** processing fee, read from the charge's balance transaction by the payment webhook (ITS-148). Reports use it when it's set, and fall back to the estimate when it isn't.

The buyer and seller can update their own `transactions` row through RLS, so a trigger (`transactions_guard_pricing`) refuses direct changes to these columns. Only RPCs and edge functions can write them.

## Retool

| RPC                                       | Role       | Does                                                                                                                                   |
| ----------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `pricing_settings()`                      | any member | The eight settings above, with their descriptions.                                                                                     |
| `set_pricing_setting(key, value, reason)` | owner      | Changes one setting. Validates the value and requires a reason. Applies to orders priced afterwards. Audited as `pricing_setting.set`. |
| `fee_ledger(from, to, limit)`             | any member | Paid orders in the period, newest first, with every amount and the net.                                                                |
| `fee_summary(from, to)`                   | any member | Paid orders grouped by the fee option they were priced with: orders, GMV (item + shipping), fees, Stripe costs and net.                |
