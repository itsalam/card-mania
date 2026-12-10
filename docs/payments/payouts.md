# Seller payouts (ITS-149)

Sellers get paid through **Stripe Connect**. Each seller has an Accounts v2 recipient account. The platform pays Stripe's fees and covers losses, and onboarding happens on Stripe's hosted page. The reasoning is in [provider-decision.md](./provider-decision.md).

## Pieces

| Piece                                                                                      | What it does                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `public.seller_payment_accounts`                                                           | One row per seller: `stripe_account_id` and the status Stripe reports. Sellers can read their own row. Only edge functions write to it.                                                                                                                                                         |
| `public.stripe_events`                                                                     | Webhook event ids that have been processed, so redeliveries and out-of-order events apply once.                                                                                                                                                                                                 |
| `transactions.payout_*`, `paid_at`, `seller_amount_cents`, `stripe_*`                      | Payout state for each sale: `none → held → pending → paid / failed / canceled`. ITS-148 sets `held` when the buyer pays.                                                                                                                                                                        |
| `platform_flags.require_seller_payouts`                                                    | **The sale gate.** When it's on, a transaction can't be created (accepted offer / Buy Now) until the seller's payouts are active (`SELLER_PAYOUTS_REQUIRED`). It ships **off** because there's no payment step yet. Turn it on with ITS-148.                                                    |
| `stripe-connect` (user, JWT)                                                               | `onboard` creates the account if needed and returns a hosted onboarding link. `status` re-reads Stripe and syncs the row. `dashboard` returns a login link to the seller's Express dashboard.                                                                                                   |
| `stripe-webhook` (Stripe-signed)                                                           | Handles `account.updated`, which syncs the seller row, and `payout.*`, which sets the transaction to the payout's current status in Stripe. Event logic is in `handle.ts`. Every event is recorded in `stripe_events`.                                                                          |
| `stripe-payout-release` (service key only)                                                 | Pays out a transaction's `seller_amount_cents` once the funds are available. It's idempotent: one payout per transaction. `{ transaction_id }` releases one (admin action); `{}` is batch mode, run by the `payout-release` cron for completed orders (see [order-chain.md](./order-chain.md)). |
| `admin.payouts_nearing_hold_limit()`                                                       | For Retool: held payouts more than 75 days old. Stripe pays out held funds itself at **90 days**.                                                                                                                                                                                               |
| App: Settings → Selling → **Payouts** (`/(tabs)/profile/payouts`, web `/settings/payouts`) | Shows the status and has a button to set up or continue onboarding, or to open the dashboard. Web: Stripe returns sellers to `/settings/payouts?status=return`, and `?status=refresh` creates a new link. App: see **Getting back to the app** below.                                           |

## Getting back to the app

The app's onboarding can't return to `/settings/payouts`. The app opens Stripe in its own browser session, which isn't signed in to the website, so the web route guard would show the landing page. Instead (found in the ITS-219 device test, Dec 9, 2026):

1. The app calls `stripe-connect` with `client: 'app'`, which sets the return and refresh URLs to the public `/payouts-return?status=…` page (`stripe-connect/urls.ts`).
2. It opens the link with `WebBrowser.openAuthSessionAsync`, waiting for `cardmania://settings/payouts`. The session is ephemeral, so iOS doesn't first ask to "sign in" with stripe.com.
3. `/payouts-return` (`app/payouts-return.web.tsx`) redirects to `cardmania://settings/payouts?status=…`. The session sees that URL and closes itself, and the Payouts screen re-reads the status. If it came back with `status=refresh`, the app opens one fresh link.

Stripe only accepts https return URLs, so this can't be tested end to end against a local web server. The page has to be deployed to `WEB_BASE_URL` (`cardmania.info` by default), which updates when `staging` is promoted to `main`.

The setup wizard's optional last step for traders ("Get paid for your sales") uses the same flow. It marks setup complete once the link exists, before Stripe opens.

## Rules learned in testing (ITS-208)

- **Seller website:** Stripe requires one for individual sellers and rejects placeholder domains. We send the seller's storefront, `https://cardmania.info/<username>`.
- **Terms of Service:** the seller has to accept Stripe's ToS themselves, so the platform can't attest on their behalf.
- **Payout schedule:** sellers' payouts are set to `manual`, so funds wait in their Stripe balance until we release them.
- **Fund availability:** sale funds become _available_ after Stripe's settlement delay. Until then, release returns `funds_not_available`, and the caller should retry later.
- **Event order:** events arrive late, out of order and more than once. Handlers re-read the object from Stripe and write its current state, never the state the event names (ITS-220). A payout can go `paid` → `failed`, so a late `payout.paid` must not overwrite `failed`.
- **Payouts we didn't release** (no transaction has that `stripe_payout_id`, e.g. Stripe's own 90-day payout) are acknowledged without calling Stripe.
- **Account events are listed by name** (`ACCOUNT_EVENTS` in `handle.ts`); a prefix match would also catch `v2.core.account_link.returned`.
- **API version:** v2 endpoints need a `Stripe-Version` header. It's pinned in `_shared/stripe.ts` (`STRIPE_API_VERSION`).

## Setup per environment

Edge function secrets (`supabase secrets set …` for staging, `supabase/functions/.env.local` for local):

| Secret                          | Value                                                                               |
| ------------------------------- | ----------------------------------------------------------------------------------- |
| `STRIPE_SECRET_KEY`             | `sk_test_…` (staging), `sk_live_…` (production, later)                              |
| `STRIPE_WEBHOOK_SECRET`         | Signing secret of the **platform** webhook endpoint                                 |
| `STRIPE_CONNECT_WEBHOOK_SECRET` | Signing secret of the **Connect** webhook endpoint ("events on connected accounts") |
| `WEB_BASE_URL`                  | Optional. Defaults to `https://cardmania.info`                                      |

Stripe Dashboard → Developers → Webhooks. Point both endpoints at `https://<project>.supabase.co/functions/v1/stripe-webhook`:

- **Connect endpoint:** `account.updated`, `payout.paid`, `payout.failed`, `payout.canceled` (optionally `payout.updated`, which also moves `in_transit` payouts to `pending`). Snapshot payload; thin events are a post-beta follow-up (ITS-221).
- **Platform endpoint:** `payment_intent.succeeded` (ITS-148, see [checkout.md](./checkout.md)). Dispute events are a follow-up.

### Local testing

```bash
supabase functions serve --env-file supabase/functions/.env.local
stripe listen --forward-to http://127.0.0.1:54321/functions/v1/stripe-webhook \
  --forward-connect-to http://127.0.0.1:54321/functions/v1/stripe-webhook \
  --events account.updated,payout.paid,payout.failed,payout.canceled,payout.updated,payment_intent.succeeded
# put the printed whsec_… in supabase/functions/.env.local as STRIPE_WEBHOOK_SECRET
```

Release a payout by hand (local):

```bash
curl -X POST http://127.0.0.1:54321/functions/v1/stripe-payout-release \
  -H "Authorization: Bearer <service role key>" -H "content-type: application/json" \
  -d '{"transaction_id":"<uuid>"}'
```
