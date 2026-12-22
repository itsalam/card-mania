// Applies the Auth email subjects, templates, sender name and address to a hosted project (ITS-218),
// through the Management API. Auth settings aren't part of `db push`, and `supabase config
// push` would also push config.toml's local-only values (e.g. the Twilio placeholders).
//
//   SUPABASE_ACCESS_TOKEN=sbp_… node scripts/email-templates/push.mjs [--dry-run] [env]
//
// env defaults to staging (supabase/environments.json). Sends only the keys listed below.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { EMAILS, render } from './emails.mjs'

const SENDER_NAME = 'ShadowBx'
// Must be on a domain verified for sending in Resend (the SMTP provider).
const SENDER_EMAIL = 'no-reply@shadowbx.app'

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const env = args.find((a) => !a.startsWith('--')) ?? 'staging'
const root = join(import.meta.dirname, '../..')
const environments = JSON.parse(readFileSync(join(root, 'supabase/environments.json'), 'utf8'))
const ref = environments[env]?.projectRef
if (!ref) throw new Error(`no projectRef for "${env}" in supabase/environments.json`)

const body = { smtp_sender_name: SENDER_NAME, smtp_admin_email: SENDER_EMAIL }
for (const email of EMAILS) {
  const html = render(email)
  // The committed files must match what's sent, so review happens on the real HTML.
  const committed = readFileSync(join(root, 'supabase/templates', `${email.key}.html`), 'utf8')
  if (committed !== html)
    throw new Error(`supabase/templates/${email.key}.html is stale: run build.mjs`)
  body[`mailer_subjects_${email.key}`] = email.subject
  body[`mailer_templates_${email.key}_content`] = html
}

console.log(`${env} (${ref}): ${Object.keys(body).length} settings`)
for (const [k, v] of Object.entries(body))
  console.log(`  ${k}: ${v.length > 70 ? `<${v.length} chars>` : v}`)
if (dryRun) process.exit(0)

const token = process.env.SUPABASE_ACCESS_TOKEN
if (!token) throw new Error('set SUPABASE_ACCESS_TOKEN (a personal access token)')
const url = `https://api.supabase.com/v1/projects/${ref}/config/auth`
const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }

const res = await fetch(url, { method: 'PATCH', headers, body: JSON.stringify(body) })
if (!res.ok) throw new Error(`PATCH ${res.status}: ${await res.text()}`)

// Read back and compare, so a silently ignored key shows up.
const live = await (await fetch(url, { headers })).json()
const mismatched = Object.keys(body).filter((k) => live[k] !== body[k])
if (mismatched.length) throw new Error(`not applied: ${mismatched.join(', ')}`)
console.log('applied and verified')
