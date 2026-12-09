# Checkout and Buy Now (ITS-148)

Buyers pay through Stripe. Each sale is a **destination charge**: the seller's share goes to their connected account and waits there until the order completes (payouts are manual, see [payouts.md](./payouts.md)). The platform keeps its share as the application fee, and collects tax with **Stripe Tax**. How the amounts are worked out is in [fees.md](./fees.md).

Decisions (ITS-207 on Dec 8, ITS-148 on Dec 9 2026):

- **Buy Now is an instant purchase.** Paying at the asking price creates the order and holds the card, and the seller doesn't accept it. Make Offer keeps the accept step, and an accepted offer is paid through the same checkout.
- **Prices are CAD and all-in.** The seller's asking price includes shipping, so there's no shipping line. Existing listings kept their numbers when the currency changed from USD to CAD.
- **Tax** is collected with Stripe Tax, from the buyer's shipping address. It can be switched off with the `collect_tax` setting.
- **Sellers must be verified to sell through Buy Now.** Stripe only sends a payment to a seller whose payouts are set up. An unverified seller can still list and take offers, but `buy_now` refuses with `SELLER_PAYOUTS_REQUIRED`.

Part 1 is the backend. The app's Buy Now and Pay screens are part 2. Saved cards are part 3 (see [Saved cards](#saved-cards)).

## Order lifecycle

```
buy_now() ──────────────┐
accept_offer() ─────────┴─▶ transactions: status pending, payment_status awaiting_payment,
                            copies held, payment_due_at set
   │  app → checkout edge function: Stripe Tax → _price_transaction() → PaymentIntent
   │  app confirms the PaymentIntent (Payment Sheet / Payment Element)
   │  stripe-webhook payment_intent.succeeded → _mark_transaction_paid()
   ▼
payment_status paid, payout_status held, seller notified ("New order") → the seller ships
(the order chain in order-chain.md from here)

Not paid by payment_due_at (order-payment-expiry cron, every 5 min), or the buyer cancels
(cancel_unpaid_transaction) → payment_status expired, status canceled, hold released,
offer expired / cancelled.
```

- **Buy Now** gives the buyer `buy_now_payment_minutes` (30) to pay.
- **Accepted offers** wait for payment only when the `require_payment` flag is on. They get `offer_payment_hours` (48). The flag ships **off**, so offers keep working as before until the app's payment screens are live. Turn it on together with `require_seller_payouts`.
- **Unpaid orders can't move.** Shipping, delivering, completing or disputing an unpaid order fails with `ORDER_UNPAID`. The buyer and seller can't change any payment column directly.
- **Notifications:** the seller isn't told about a Buy Now until it's paid. Then they get `transaction_paid` ("New order … Ship it to the buyer."). When an accepted offer isn't paid in time, both parties get "Offer expired: the buyer didn't pay in time".

Migration: `supabase/migrations/20261222000000_its148_checkout.sql`. Tests: `supabase/tests/checkout.sql`, `supabase/functions/checkout/checkout.test.ts` and `supabase/functions/stripe-webhook/handle.test.ts`.

## RPCs

| RPC                                                                | Who          | Does                                                                                                                                                                                                        |
| ------------------------------------------------------------------ | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `buy_now(listing_item_id, quantity = 1, card_snapshot)`            | buyer        | Checks the listing is listed, priced, in stock and not the buyer's own, and that the seller's payouts are ready. Creates the accepted `buy_now` offer and the order awaiting payment, and holds the copies. |
| `cancel_unpaid_transaction(offer_id)`                              | buyer        | Ends an unpaid order and releases the hold.                                                                                                                                                                 |
| `expire_unpaid_transactions()`                                     | cron         | Ends unpaid orders past `payment_due_at`.                                                                                                                                                                   |
| `_mark_transaction_paid(payment_intent, transaction, amount, fee)` | service only | Called by the webhook. Returns `paid`, `already_paid`, `expired`, `amount_mismatch` or `not_found`.                                                                                                         |

## `checkout` edge function

`POST { transaction_id }` with the buyer's JWT returns:

`{ client_secret, payment_intent_id, customer_id, customer_session_client_secret, payment_due_at, pricing: { item_cents, tax_cents, buyer_fee_cents, buyer_total_cents } }`

1. Checks the caller is the buyer, the order is awaiting payment and isn't about to expire, and it has a complete Canadian shipping address.
2. Asks Stripe Tax for the tax on the item, at the shipping address (`tax/calculations`, product code `STRIPE_TAX_CODE`, default `txcd_99999999`).
3. Prices the order with `_price_transaction()`, using the ITS-150 fee settings.
4. Creates the buyer's Stripe customer the first time (`stripe_customers`).
5. Creates the order's PaymentIntent, or updates the existing one if the amount changed. It's a CAD destination charge to the seller with `application_fee_amount`. There's one PaymentIntent per order.
6. Creates a CustomerSession for the payment form's saved cards (see below). If that fails, it's reported to Sentry and `customer_session_client_secret` is null: the buyer can still pay by typing a card.

Error codes: `NOT_FOUND` 404, `ALREADY_PAID` 409, `NOT_PAYABLE` 409, `EXPIRED` 410, `ADDRESS_REQUIRED` 422, `SELLER_PAYOUTS_REQUIRED` 409, and 502 for a Stripe error.

## Saved cards

Cards are saved in Stripe, on the buyer's Stripe customer. We never store card data; the app only sees brand, last 4 and expiry.

- **Saving:** the checkout's CustomerSession (`customerSessionParams`) turns on the payment form's "Save payment details" box, on both the Payment Sheet (native, `mobile_payment_element`) and the Payment Element (web, `payment_element`). A card is saved only when the buyer ticks it, and only those cards (`allow_redisplay: always`) are shown again.
- **Paying with a saved card:** the form lists them first. The buyer can also remove one there.
- **Settings → Buying → Payment methods** lists the cards and removes them, through the `payment-methods` edge function:
  - `POST { action: 'list' }` → `{ cards: [{ id, brand, last4, exp_month, exp_year, expired }] }`. Empty if the buyer has never checked out; it doesn't create a Stripe customer.
  - `POST { action: 'remove', payment_method_id }` → `{ removed }`. Detaches the card, and returns 404 if it isn't one of the caller's.
- A CustomerSession lasts 30 minutes, so the checkout screen re-fetches it every 20.
- There's no "add a card" screen: cards are added at checkout.

## Webhook

`payment_intent.succeeded` on the platform endpoint. The handler reads the PaymentIntent from Stripe, with `latest_charge.balance_transaction` for Stripe's actual fee, then calls `_mark_transaction_paid`:

| Outcome                   | Then                                                                                                             |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `paid`, `already_paid`    | Records the Stripe Tax transaction from the calculation (`stripe_tax_transaction_id`). Idempotent.               |
| `expired` (paid too late) | Full refund, taking back the seller's share and the platform fee (`reverse_transfer`, `refund_application_fee`). |
| `amount_mismatch`         | Full refund, plus a Sentry alert.                                                                                |
| `not_found`               | Sentry alert.                                                                                                    |

## Setup per environment

- **Stripe Tax:** turn it on in the Dashboard, set the head office address, and add a registration for each province the platform collects in. Without registrations, calculations return zero tax.
- **Platform webhook endpoint:** add `payment_intent.succeeded`. It uses the same URL as the Connect endpoint, `…/functions/v1/stripe-webhook`, signed with `STRIPE_WEBHOOK_SECRET`.
- **Optional secret:** `STRIPE_TAX_CODE` overrides the product tax code.
- **Local testing:** add `payment_intent.succeeded` to the `stripe listen --events` list in payouts.md.
