import { assertEquals } from 'jsr:@std/assert@1'
import { CONSENT_TEXT, handleWaitlist } from './handler.ts'

const post = (body: unknown) =>
  new Request('http://x/waitlist', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })

function recorder(message?: string) {
  const calls: string[][] = []
  const join = (...args: [string, string]) => {
    calls.push(args)
    return Promise.resolve({ error: message ? { message } : null })
  }
  return { calls, join }
}

Deno.test('a valid email is trimmed and joined with the consent wording', async () => {
  const { calls, join } = recorder()
  const res = await handleWaitlist(post({ email: ' a@example.com ', website: '' }), join)
  assertEquals(res.status, 200)
  assertEquals(await res.json(), { ok: true })
  assertEquals(calls, [['a@example.com', CONSENT_TEXT]])
})

Deno.test('a filled hidden field looks like success but saves nothing', async () => {
  const { calls, join } = recorder()
  const res = await handleWaitlist(post({ email: 'a@example.com', website: 'spam' }), join)
  assertEquals(res.status, 200)
  await res.body?.cancel()
  assertEquals(calls, [])
})

Deno.test('bad requests are refused before the database', async () => {
  const { calls, join } = recorder()
  const cases: [Request, number][] = [
    [post({ email: 'nope' }), 400],
    [post({ email: 42 }), 400],
    [post('null'), 400],
    [post('{'), 400],
    [post({ email: `${'a'.repeat(250)}@example.com` }), 400],
    [post('x'.repeat(2_001)), 413],
    [new Request('http://x/waitlist'), 405],
  ]
  for (const [req, status] of cases) {
    const res = await handleWaitlist(req, join)
    assertEquals(res.status, status)
    await res.body?.cancel()
  }
  assertEquals(calls, [])
})

Deno.test('the hourly cap is a 429 and other database errors are a plain 500', async () => {
  const busy = await handleWaitlist(
    post({ email: 'a@example.com' }),
    recorder('waitlist_busy').join
  )
  assertEquals(busy.status, 429)
  await busy.body?.cancel()
  const down = await handleWaitlist(
    post({ email: 'a@example.com' }),
    recorder('secret detail').join
  )
  assertEquals(down.status, 500)
  assertEquals(await down.json(), { error: 'failed' })
})
