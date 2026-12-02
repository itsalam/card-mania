# Payment provider decision (ITS-147)

**Status:** Accepted: Stripe Connect (Dec 2, 2026). The business terms in [Decisions for the founder](#decisions-for-the-founder) are still open.
**Date:** Dec 1, 2026. Prices and docs were checked on this date; the sources are at the end.
**Epic:** ITS-146 (Checkout, payments & payouts). This supersedes ITS-21.

## Recommendation

Use **Stripe Connect**. The platform owns pricing, and the pieces are:

- **Destination charges** with `application_fee_amount` for the 1.5% fee.
- **Manual payouts** on each seller's connected account, released when the buyer confirms delivery or the resolution window ends.
- **Stripe-hosted onboarding (KYC)** through a web Account Link. Create new connected accounts with Accounts v2, not the legacy Express type.
- **Payment Sheet** (`@stripe/stripe-react-native`) on iOS/Android and the **Payment Element** (Stripe.js) on web.

Stripe is the only candidate that covers every requirement with documented Canadian support. It also has a first-class Expo SDK. PayPal is the only credible alternative, but its Canada marketplace support and hold periods aren't documented publicly, and it has no native React Native SDK. The Canadian processors (Helcim, Moneris, ValPay) don't document split payments or platform-held payouts; see [below](#canadian-processors-helcim-moneris-valpay).

## Requirements vs. candidates

| Requirement                  | Stripe Connect                                                                                              | PayPal (Multiparty / Platforms)                                                                      |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Split payment + platform fee | ✅ `application_fee_amount` on destination charges                                                          | ✅ Partner fee, settled daily, same currency as the sale. Not available for first-party integrations |
| Seller onboarding + KYC      | ✅ Stripe-hosted or embedded. Canada is listed for Express. Risk-based KYC is included in the account fee   | ⚠️ Sellers need a PayPal **business** account. Canada support isn't stated on the Platforms page     |
| Payouts with a hold          | ✅ Manual payouts hold funds for up to **90 days** ("all other countries"; the US gets 2 years). Not escrow | ⚠️ "Delayed disbursement" exists (US/IN help pages); no Canadian page and no stated hold length      |
| Refunds / chargebacks        | Platform balance is debited on destination charges; recover by reversing the transfer. CA$15/dispute        | CA$20/chargeback                                                                                     |
| Saved payment methods        | ✅ Customers + SetupIntents; Payment Sheet shows saved cards                                                | ✅ Vaulting                                                                                          |
| CAD + Canadian tax           | ✅ CAD settlement. Stripe Tax: 0.5%/txn (no-code) or CA$0.50/txn (API)                                      | CAD ✅. No tax product                                                                               |
| Native SDK (Expo)            | ✅ `@stripe/stripe-react-native` 0.63.0 for SDK 55: config plugin, needs a dev build for Apple/Google Pay   | ❌ No first-party RN SDK; WebView or redirect                                                        |
| Web                          | ✅ Payment Element (Stripe.js) in `.web.tsx` routes. The RN package is iOS/Android only                     | ✅ JS SDK                                                                                            |

### Canadian processors: Helcim, Moneris, ValPay

All three can take card payments in Canada. None of them documents the marketplace pattern we need: one buyer charge split between a seller and the platform, with the platform holding the seller's share and releasing it later. Each could only work in one of two shapes, and both are worse than Stripe:

- **Every seller becomes a merchant.** Each seller opens their own merchant account, and the buyer is charged on that account. The platform's 1.5% would have to be invoiced or debited separately, since none of these providers documents an application fee. Holds wouldn't work either: payouts are the seller's own settlement, which the platform can't control.
- **The platform becomes the merchant.** The platform charges the buyer on its own account, then pays each seller by EFT. The platform would then hold other people's money. That likely makes Card Mania a payment service provider under the **Retail Payment Activities Act**, which means registering with the Bank of Canada and safeguarding funds. It would also carry all chargeback risk, with no KYC on the sellers it pays.

| Requirement                  | Helcim                                                                                                                                             | Moneris                                                                                                                         | ValPay                                                                                                                                                               |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What it is                   | Canadian processor with interchange-plus pricing, no monthly fees                                                                                  | Canada's largest acquirer; "not a PayFac"                                                                                       | PayFac-as-a-Service for SaaS platforms (Canada listed among locations)                                                                                               |
| Split payment + platform fee | ❌ Each charge runs on one merchant's `api-token`. "Revenue share" is a monthly partner profit share on referred merchants, not a per-sale fee     | ❌ Not documented. Platforms use Merchant Lifecycle APIs "under a variety of partnership models," or become a registered PayFac | ❌ Not documented. A revenue-share model, with the split "modeled on a call"                                                                                         |
| Seller onboarding + KYC      | ⚠️ Connected-account registration creates a **production Helcim merchant account** per seller (sole proprietorship listed; individuals not stated) | ⚠️ Onboarding APIs for merchants; the PayFac takes on underwriting and risk                                                     | ⚠️ Merchant onboarding with ownership and documents. "Individual" was **removed** as an entity type, so casual collectors would have to register as sole proprietors |
| Platform-held payouts        | ❌ Not documented                                                                                                                                  | ⚠️ A Payouts API to "merchant or recipient bank accounts" (its reference page is a 404, so it's unverified)                     | ❌ Only delayed capture (an auth hold), not a payout hold                                                                                                            |
| Saved cards                  | ✅ Customer API card vault                                                                                                                         | ✅ Hosted tokenization                                                                                                          | Not stated                                                                                                                                                           |
| Native SDK (Expo)            | ❌ HelcimPay.js is a web modal only, so a WebView is needed                                                                                        | ❌ No SDKs named                                                                                                                | ❌ Web drop-in and hosted checkout only                                                                                                                              |
| Online pricing               | Interchange+ 0.50% + 25¢ (<$50K/mo); $15 lost chargeback; no refund fee                                                                            | Not published for online                                                                                                        | "IC+", with no numbers published                                                                                                                                     |

**Verdict:** these fit a single business selling its own goods, not a peer-to-peer marketplace. Helcim's interchange-plus pricing is cheaper per sale than Stripe's flat 2.9% + 30¢. Interchange on Canadian consumer cards is roughly 1.0–1.6%, so a $100 sale would cost about $1.75–2.35 rather than $3.20. That isn't enough to offset the per-seller merchant accounts, building our own fee and hold logic, the RPAA exposure, and having no mobile SDK. **Revisit Helcim, or Moneris as a PayFac partner, only if volume grows enough that interchange-plus savings would pay for a custom payouts stack.**

**Ruled out without a deep dive:**

- **Adyen for Platforms:** sales-led onboarding with volume minimums, which is too heavy for a beta.
- **Square:** no documented marketplace split-pay or payouts for third-party sellers in Canada.
- **Merchant-of-record providers (Paddle, Lemon Squeezy):** built for digital goods sold by the platform itself, not peer-to-peer physical goods.

**App Store:** physical goods aren't subject to in-app purchase rules, so Stripe/Apple Pay through Payment Sheet is allowed.

## Cost per sale (Stripe, platform-owned pricing)

Domestic card, CAD, with the seller paid out once per sale:

| Card price | Card processing (2.9% + 0.30) | Payout (0.25% + 0.25) | Platform fee (1.5%) | **Net to platform** |
| ---------- | ----------------------------- | --------------------- | ------------------- | ------------------- |
| $20        | $0.88                         | $0.30                 | $0.30               | **−$0.88**          |
| $100       | $3.20                         | $0.50                 | $1.50               | **−$2.20**          |
| $1,000     | $29.30                        | $2.75                 | $15.00              | **−$17.05**         |

Additional costs:

- **CA$2 per monthly active seller**, meaning a seller who received a payout that month.
- International cards add 0.8%, and currency conversion adds 2%.
- Stripe Tax, if used, adds 0.5% or CA$0.50 per transaction.
- Processing fees aren't returned on refunds.
- PayPal card processing is about the same: 2.70% + 0.30 CAD, CA$20 chargebacks.

**A 1.5% fee doesn't cover processing.** Under the platform-owned model, the platform pays the Stripe fees out of its own balance. Someone has to absorb about 3.2–4.4% of each sale. See decision 1.

The alternative is **Stripe-owned pricing**:

- Direct charges, with Stripe fees taken from the seller.
- No account or payout fees for the platform.

It's not recommended. Direct charges put refunds and chargebacks on the seller's balance, and they're aimed at SaaS-style platforms. It also gives the platform less control over holds and release timing, which the order chain (ITS-152) needs.

## How it maps onto our schema

Today, `transactions` (`supabase/migrations/20260320000000_offers.sql`) is the order. It has `status ∈ pending, shipped, completed, disputed`, and status changes go through the RPCs in `20261123000000_its121_its122_offer_transaction_rpcs.sql`.

Sketch only. The migrations belong to ITS-148, ITS-149 and ITS-150.

```
offer accepted / Buy Now ──► transactions(pending_payment)  ── reserve items (ITS-197)
        │  edge fn: create PaymentIntent
        │    amount = item + shipping + tax (+ buyer fee?)
        │    application_fee_amount = 1.5% (+ processing recovery?)
        │    transfer_data.destination = seller acct
        ▼
webhook payment_intent.succeeded ──► transactions(paid) ── funds sit in seller balance (manual payouts)
        │  payment timeout → cancel PI, release reservation (ITS-197)
        ▼
seller ships (tracking, ITS-152) ──► transactions(shipped)
        ▼
buyer confirms OR resolution window ends ──► transactions(completed) ── edge fn: create Payout on seller acct
        │
charge.dispute.created / buyer dispute ──► transactions(disputed) ── hold payout; refund + reverse_transfer if lost
```

New data:

| Table                     | Columns                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------ |
| `seller_payment_accounts` | `user_id`, `stripe_account_id`, `charges_enabled`, `payouts_enabled`, `requirements_due`         |
| on `transactions`         | `payment_intent_id`, `amount_*` breakdown, `platform_fee`, `payout_id`, `paid_at`, `released_at` |
| `stripe_events`           | event id (processed once) for idempotent webhooks                                                |

All Stripe calls go through edge functions using the `sb_secret` pattern. The client only gets a PaymentIntent client secret and an ephemeral key.

**The 90-day hold limit matters:** the resolution window plus shipping time has to fit inside it. Add a cron job that pays out or escalates anything that has been held for close to 90 days.

## Risks and things to verify

1. **Sales tax (needs an accountant).**
   - Under CRA's digital-economy rules, a **distribution platform operator** must collect GST/HST on "qualifying tangible personal property" sold by **non-registered vendors**. That covers goods held in a Canadian fulfilment warehouse _or shipped to a buyer in Canada_.
   - Registration is required above a CA$30,000 threshold.
   - The provincial rules have no threshold or a low one:
     - BC PST: CA$10,000
     - Saskatchewan PST: none
     - Manitoba RST: none
     - Quebec QST: collects on some goods
   - Card Mania "controls or sets the essential elements of the transaction", so it likely qualifies as a platform operator.
   - **Unresolved:** whether private collectors selling personal-use cards make taxable supplies at all. CRA's plain-language pages don't say. Get advice before taking real money. Stripe Tax can do the calculation, but it doesn't settle the obligation.
2. **Chargeback liability.** With destination charges, disputes debit the **platform** balance. Holding payouts until delivery is the main defence; the alternative is reversing transfers.
3. **Onboarding friction.** Casual sellers must finish KYC (ID, bank account) before their first payout. Onboarding can be deferred until a seller's first sale.
4. **Accounts v2 is new.**
   - Stripe now steers new platforms to Accounts v2 and marks the Express docs as legacy.
   - Some v2 docs are preview API versions (`2026-11-18.preview`).
   - Before ITS-149, confirm Accounts v2 works for a Canadian platform with Canadian individual sellers, or fall back to v1 Express. Canada is documented for Express.
5. **Payment Sheet and Apple/Google Pay need a dev build, not Expo Go.** The repo already uses dev builds (`expo run:ios`).
6. **Not escrow.** Stripe says manual payouts are not an escrow service. Avoid calling it "escrow" in the app or the legal copy.

## Decisions for the founder

1. **Who pays card processing (about 2.9% + 30¢)?** Pick one:
   - (a) Add a buyer "service fee" on top. This is common in card marketplaces.
   - (b) Deduct it from the seller's payout alongside the 1.5%.
   - (c) The platform absorbs it during beta. This loses money on every sale (see the table above).
2. **How long is the hold/resolution window** after delivery before the seller is paid (e.g. 3 days)? It must stay well under 90 days in total.
3. **Do we collect tax at beta, or launch beta without real money?** For example, use Stripe test mode or invite-only sales. That depends on the accountant's answer to risk 1.
4. **Can sellers list before KYC,** with onboarding required on their first sale, or must they finish KYC first?

## Optional proof in Stripe test mode

Once there's a Stripe account with a test key, run this through the Stripe CLI:

1. Create a Canadian connected account.
2. Create a CAD PaymentIntent with `application_fee_amount` (1.5%) and `transfer_data.destination`.
3. Pay with a test card.
4. Check that the platform balance shows the fee and that the connected account's balance holds the rest under `payouts.schedule.interval=manual`.

## Sources (checked Dec 1, 2026)

**Stripe**

- Connect pricing (Canada): https://stripe.com/en-ca/connect/pricing
- Card pricing (Canada): https://stripe.com/en-ca/pricing
- Charge types: https://docs.stripe.com/connect/charges
- Destination charges: https://docs.stripe.com/connect/destination-charges
- Manual payouts: https://docs.stripe.com/connect/manual-payouts
- Express accounts (legacy): https://docs.stripe.com/connect/express-accounts
- Accounts v2: https://docs.stripe.com/connect/accounts-v2
- Embedded onboarding: https://docs.stripe.com/connect/embedded-onboarding
- Marketplace tax in Canada (Oct 2024): https://stripe.com/guides/understanding-the-tax-obligations-of-marketplaces-in-canada

**Expo**

- Stripe SDK (Expo 55): https://docs.expo.dev/versions/v55.0.0/sdk/stripe

**PayPal**

- Merchant fees (Canada): https://www.paypal.com/ca/webapps/mpp/merchant-fees
- Platforms overview: https://developer.paypal.com/docs/multiparty/
- Seller onboarding: https://developer.paypal.com/docs/multiparty/seller-onboarding/

**Helcim**

- Programmatic revenue share: https://devdocs.helcim.com/docs/programmatic-revenue-share
- Connected account registrations: https://devdocs.helcim.com/docs/connected-account-registrations
- Pricing: https://www.helcim.com/pricing/

**Moneris**

- Merchant Lifecycle APIs: https://www.moneris.com/en/partners/partner-with-moneris/software-platforms/merchant-lifecycle-apis
- API introduction: https://developer.moneris.com/moneris-api/docs/introduction

**ValPay**

- Home and FAQ: https://valpay.com/
- Pricing: https://valpay.com/pricing
- Developers and changelog: https://valpay.com/developers

**CRA**

- Digital economy definitions: https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/gst-hst-businesses/digital-economy-gsthst/digital-economy-definitions.html
- Do you need to register: https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/gst-hst-businesses/digital-economy-gsthst/find-out-need-register.html
