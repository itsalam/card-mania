import { assertEquals } from 'jsr:@std/assert@1'
import { onboardingUrls } from './urls.ts'

Deno.test('web onboarding returns to the Payouts page', () => {
  assertEquals(onboardingUrls('https://cardmania.info'), {
    return_url: 'https://cardmania.info/settings/payouts?status=return',
    refresh_url: 'https://cardmania.info/settings/payouts?status=refresh',
  })
})

Deno.test('app onboarding returns to the public page that hands back to the app', () => {
  assertEquals(onboardingUrls('https://cardmania.info', 'app'), {
    return_url: 'https://cardmania.info/payouts-return?status=return',
    refresh_url: 'https://cardmania.info/payouts-return?status=refresh',
  })
})

Deno.test('unknown clients get the web URLs', () => {
  assertEquals(
    onboardingUrls('https://x.test', 'other').return_url,
    'https://x.test/settings/payouts?status=return'
  )
})
