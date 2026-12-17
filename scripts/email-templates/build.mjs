// Writes supabase/templates/<key>.html from emails.mjs (ITS-218).
//   node scripts/email-templates/build.mjs
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { EMAILS, render } from './emails.mjs'

const dir = join(import.meta.dirname, '../../supabase/templates')
for (const email of EMAILS) {
  writeFileSync(join(dir, `${email.key}.html`), render(email))
  console.log(`supabase/templates/${email.key}.html`)
}
