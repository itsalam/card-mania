import { assertEquals } from 'jsr:@std/assert@1'
import { corsHeaders } from './cors.ts'

Deno.test('our own sites may call the functions from the browser', () => {
  for (const origin of [
    'https://shadowbx.app',
    'https://www.shadowbx.app',
    'https://shadowbx.io',
    'https://www.shadowbx.io',
    'https://staging.shadowbx.app',
  ]) {
    assertEquals(corsHeaders(origin)['Access-Control-Allow-Origin'], origin)
  }
})

Deno.test('other sites get no CORS headers', () => {
  for (const origin of ['', 'null', 'https://example.com', 'https://shadowbx.app.example.com']) {
    assertEquals(corsHeaders(origin), {})
  }
})
