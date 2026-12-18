// Sites whose pages may call the functions from a browser.
export const ALLOWED_ORIGINS = new Set([
  'https://shadowbx.app',
  'https://www.shadowbx.app',
  'https://shadowbx.io',
  'https://www.shadowbx.io',
  'https://staging.shadowbx.app',
  'http://localhost:8081',
  'http://localhost:19006',
  'http://127.0.0.1:8081',
])

export function corsHeaders(origin: string, methods = 'GET, OPTIONS'): Record<string, string> {
  if (!ALLOWED_ORIGINS.has(origin)) return {}
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': methods,
    'Access-Control-Allow-Headers':
      'authorization, content-type, x-client-info, apikey, idempotency-key, x-internal',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}
