import { readFileSync } from 'fs'
import { join } from 'path'

// The waitlist stores the wording people agreed to, so the page and the function must match.
test('the landing page shows the consent wording the waitlist function records', () => {
  const read = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8')
  const consent = read('supabase/functions/waitlist/handler.ts').match(
    /CONSENT_TEXT =\s*"([^"]+)"/
  )?.[1]
  expect(consent).toBeTruthy()
  const page = read('public/landing/index.html').replace(/\s+/g, ' ')
  expect(page.split(consent!).length - 1).toBe(page.split('class="wl"').length - 1)
})
