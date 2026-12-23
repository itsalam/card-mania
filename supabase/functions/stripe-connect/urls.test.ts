import { assertEquals } from 'jsr:@std/assert@1'
import { onboardingUrls } from './urls.ts'

Deno.test('web onboarding returns to the Payouts page', () => {
  assertEquals(onboardingUrls('https://shadowbx.app'), {
    return_url: 'https://shadowbx.app/settings/payouts?status=return',
    refresh_url: 'https://shadowbx.app/settings/payouts?status=refresh',
  })
})

Deno.test('app onboarding returns to the public page that hands back to the app', () => {
  assertEquals(onboardingUrls('https://shadowbx.app', 'app'), {
    return_url: 'https://shadowbx.app/payouts-return?status=return',
    refresh_url: 'https://shadowbx.app/payouts-return?status=refresh',
  })
})

Deno.test('unknown clients get the web URLs', () => {
  assertEquals(
    onboardingUrls('https://x.test', 'other').return_url,
    'https://x.test/settings/payouts?status=return'
  )
})
