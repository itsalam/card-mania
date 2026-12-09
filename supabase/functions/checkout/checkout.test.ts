import { assertEquals } from 'jsr:@std/assert@1'
import {
  checkOrder,
  customerSessionParams,
  intentAction,
  OrderRow,
  paymentIntentParams,
  Pricing,
  stripeAddress,
  taxCalculationParams,
} from './checkout.ts'

const address = {
  name: 'Sam Buyer',
  street: '123 Main St',
  apt: 'Unit 4',
  city: 'Vancouver',
  state: 'BC',
  postal_code: 'V5K 0A1',
  country: 'Canada',
}

const order = (over: Partial<OrderRow> = {}): OrderRow => ({
  id: 'tx_1',
  offer_id: 'offer_1',
  buyer_id: 'buyer',
  seller_id: 'seller',
  item_cents: 4500,
  payment_status: 'awaiting_payment',
  payment_due_at: '2026-12-09T12:30:00Z',
  buyer_shipping_address: address,
  stripe_payment_intent_id: null,
  ...over,
})

const now = new Date('2026-12-09T12:00:00Z')

Deno.test('stripeAddress maps the saved-address snapshot', () => {
  assertEquals(stripeAddress(address), {
    line1: '123 Main St',
    line2: 'Unit 4',
    city: 'Vancouver',
    state: 'BC',
    postal_code: 'V5K 0A1',
    country: 'CA',
  })
  assertEquals(stripeAddress({ ...address, apt: undefined })?.line2, undefined)
})

Deno.test('stripeAddress refuses incomplete or non-Canadian addresses', () => {
  assertEquals(stripeAddress(null), null)
  assertEquals(stripeAddress({ ...address, postal_code: undefined }), null)
  assertEquals(stripeAddress({ ...address, country: 'United States' }), null)
})

Deno.test('checkOrder: the buyer can pay an order awaiting payment', () => {
  assertEquals(checkOrder(order(), 'buyer', now), null)
})

Deno.test('checkOrder: someone else, or a missing order, is not found', () => {
  assertEquals(checkOrder(order(), 'seller', now), 'NOT_FOUND')
  assertEquals(checkOrder(null, 'buyer', now), 'NOT_FOUND')
})

Deno.test('checkOrder: paid, expired and payment-free orders', () => {
  assertEquals(checkOrder(order({ payment_status: 'paid' }), 'buyer', now), 'ALREADY_PAID')
  assertEquals(checkOrder(order({ payment_status: 'expired' }), 'buyer', now), 'EXPIRED')
  assertEquals(checkOrder(order({ payment_status: 'not_required' }), 'buyer', now), 'NOT_PAYABLE')
})

Deno.test('checkOrder: refuses an order about to expire', () => {
  assertEquals(
    checkOrder(order({ payment_due_at: '2026-12-09T12:00:30Z' }), 'buyer', now),
    'EXPIRED'
  )
})

Deno.test('checkOrder: needs a shipping address for tax', () => {
  assertEquals(
    checkOrder(order({ buyer_shipping_address: null }), 'buyer', now),
    'ADDRESS_REQUIRED'
  )
})

Deno.test('taxCalculationParams: tax on top of the asking price, at the shipping address', () => {
  const params = taxCalculationParams(order(), stripeAddress(address)!)
  assertEquals(params.currency, 'cad')
  assertEquals(params.line_items[0], {
    amount: 4500,
    reference: 'tx_1',
    tax_code: 'txcd_99999999',
    tax_behavior: 'exclusive',
  })
  assertEquals(params.customer_details.address_source, 'shipping')
})

const pricing: Pricing = {
  buyer_total_cents: 5085,
  application_fee_cents: 652,
  item_cents: 4500,
  tax_cents: 585,
  buyer_fee_cents: 0,
}

Deno.test('paymentIntentParams: destination charge with the platform keeping its share', () => {
  const params = paymentIntentParams({
    order: order(),
    pricing,
    destination: 'acct_seller',
    customer: 'cus_buyer',
    taxCalculationId: 'taxcalc_1',
  })
  assertEquals(params.amount, 5085)
  assertEquals(params.currency, 'cad')
  assertEquals(params.application_fee_amount, 652)
  assertEquals(params.transfer_data, { destination: 'acct_seller' })
  assertEquals(params.metadata, {
    transaction_id: 'tx_1',
    offer_id: 'offer_1',
    tax_calculation: 'taxcalc_1',
  })
})

Deno.test('intentAction: create, reuse, update or already paid', () => {
  const intent = {
    id: 'pi_1',
    status: 'requires_payment_method',
    amount: 5085,
    application_fee_amount: 652,
  }
  assertEquals(intentAction(null, pricing), 'create')
  assertEquals(intentAction({ ...intent, status: 'canceled' }, pricing), 'create')
  assertEquals(intentAction(intent, pricing), 'reuse')
  assertEquals(intentAction({ ...intent, amount: 4500 }, pricing), 'update')
  assertEquals(intentAction({ ...intent, status: 'succeeded' }, pricing), 'paid')
})

Deno.test('customerSessionParams: save, show and remove cards on both payment forms', () => {
  const p = customerSessionParams('cus_1')
  assertEquals(p.customer, 'cus_1')
  for (const c of [p.components.payment_element, p.components.mobile_payment_element]) {
    assertEquals(c.enabled, true)
    assertEquals(c.features.payment_method_save, 'enabled')
    assertEquals(c.features.payment_method_redisplay, 'enabled')
    assertEquals(c.features.payment_method_remove, 'enabled')
    // Only cards the buyer chose to save come back.
    assertEquals(c.features.payment_method_allow_redisplay_filters, ['always'])
  }
  assertEquals(p.components.payment_element.features.payment_method_save_usage, 'on_session')
})
