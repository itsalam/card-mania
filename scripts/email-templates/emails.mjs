// Supabase Auth emails (ITS-218): one layout, one entry per email.
//
//   node scripts/email-templates/build.mjs   writes supabase/templates/<name>.html
//   node scripts/email-templates/push.mjs    applies them and the subjects to staging
//
// Edit this file, not the generated HTML. The generated files carry no comments on purpose:
// HTML comments are sent with every email. `{{ .X }}` values are filled in by Supabase
// (https://supabase.com/docs/guides/auth/auth-email-templates).

// Colours: BRAND_PURPLE in lib/constants.ts (5 header, 30 button).
const HEADER = '#2a1540'
const BUTTON = '#662d91'
const INK = '#0f172a'
const MUTED = '#64748b'
const FAINT = '#94a3b8'

// PNG, not SVG: Gmail and Outlook don't show SVG images. 224x256, shown at 56x64.
const LOGO =
  'https://zijgqgpwmqrgnzcictcb.supabase.co/storage/v1/object/public/email-assets/shadowbx-mark.png'

// support@ is received by Resend and forwarded by the support-inbound function.
const SUPPORT_EMAIL = 'support@shadowbx.app'
const SUPPORT = `mailto:${SUPPORT_EMAIL}`
const PRIVACY = 'https://shadowbx.io/policy'
const TERMS = 'https://shadowbx.io/terms'

// Supabase's mailer_otp_exp on staging is 86400 seconds.
const CODE_EXPIRY = '24 hours'

const strong = (text) => `<strong style="color: ${INK}">${text}</strong>`
const NOT_YOU = `If this wasn't you, contact us right away at <a href="${SUPPORT}" style="color: ${BUTTON}">${SUPPORT_EMAIL}</a>.`

/**
 * key: the Supabase template name (mailer_templates_<key>_content, mailer_subjects_<key>).
 * code: show {{ .Token }}. button: a link button. note: small print at the bottom.
 */
export const EMAILS = [
  {
    key: 'confirmation',
    subject: 'Your ShadowBx verification code',
    heading: 'Verify your email address',
    intro: `Enter the code below in the ShadowBx app to confirm ${strong('{{ .Email }}')}.`,
    code: true,
    button: { label: 'Confirm my email', lead: 'Or confirm via link:' },
    note: "If you didn't create a ShadowBx account, you can safely ignore this email.",
  },
  {
    key: 'recovery',
    subject: 'Reset your ShadowBx password',
    heading: 'Reset your password',
    intro: `Enter the code below in the ShadowBx app to choose a new password for ${strong('{{ .Email }}')}.`,
    // Code only (ITS-240): the app takes the code with the new password. A link would sign the
    // user in on the website without asking for a new password, and native has no handler.
    code: true,
    note: "If you didn't ask to reset your password, you can ignore this email. Your password won't change.",
  },
  {
    key: 'magic_link',
    subject: 'Your ShadowBx sign-in code',
    heading: 'Sign in to ShadowBx',
    intro: `Enter the code below in the ShadowBx app to sign in as ${strong('{{ .Email }}')}.`,
    code: true,
    button: { label: 'Sign in', lead: 'Or sign in via link:' },
    note: "If you didn't try to sign in, you can safely ignore this email.",
  },
  {
    key: 'invite',
    subject: "You're invited to ShadowBx",
    heading: "You're invited to ShadowBx",
    intro: `You've been invited to create a ShadowBx account for ${strong('{{ .Email }}')}.`,
    button: { label: 'Accept invitation' },
    note: "If you weren't expecting this invitation, you can safely ignore this email.",
  },
  {
    key: 'email_change',
    subject: 'Confirm your new ShadowBx email',
    heading: 'Confirm your new email address',
    intro: `Enter the code below in the ShadowBx app to change your email from ${strong('{{ .Email }}')} to ${strong('{{ .NewEmail }}')}.`,
    code: true,
    button: { label: 'Confirm new email', lead: 'Or confirm via link:' },
    note: "If you didn't ask to change your email, you can ignore this email and nothing will change.",
  },
  {
    key: 'reauthentication',
    subject: 'Your ShadowBx verification code',
    heading: "Confirm it's you",
    intro: 'Enter the code below in the ShadowBx app to continue.',
    code: true,
    note: `If you didn't ask for this code, someone may be trying to change your account. ${NOT_YOU}`,
  },
  {
    key: 'password_changed_notification',
    subject: 'Your ShadowBx password was changed',
    heading: 'Your password was changed',
    intro: `The password for your ShadowBx account ${strong('{{ .Email }}')} was just changed.`,
    note: NOT_YOU,
  },
  {
    key: 'email_changed_notification',
    subject: 'Your ShadowBx email address was changed',
    heading: 'Your email address was changed',
    intro: `The email address for your ShadowBx account was changed from ${strong('{{ .OldEmail }}')} to ${strong('{{ .Email }}')}.`,
    note: NOT_YOU,
  },
  {
    key: 'phone_changed_notification',
    subject: 'Your ShadowBx phone number was changed',
    heading: 'Your phone number was changed',
    intro: `The phone number for your ShadowBx account was changed from ${strong('{{ .OldPhone }}')} to ${strong('{{ .Phone }}')}.`,
    note: NOT_YOU,
  },
  {
    key: 'mfa_factor_enrolled_notification',
    subject: 'A verification method was added to your ShadowBx account',
    heading: 'Verification method added',
    intro: `A ${strong('{{ .FactorType }}')} verification method was added to your ShadowBx account.`,
    note: NOT_YOU,
  },
  {
    key: 'mfa_factor_unenrolled_notification',
    subject: 'A verification method was removed from your ShadowBx account',
    heading: 'Verification method removed',
    intro: `A ${strong('{{ .FactorType }}')} verification method was removed from your ShadowBx account.`,
    note: NOT_YOU,
  },
  {
    key: 'identity_linked_notification',
    subject: 'A sign-in method was linked to your ShadowBx account',
    heading: 'Sign-in method linked',
    intro: `Your ${strong('{{ .Provider }}')} account can now be used to sign in to ShadowBx as ${strong('{{ .Email }}')}.`,
    note: NOT_YOU,
  },
  {
    key: 'identity_unlinked_notification',
    subject: 'A sign-in method was removed from your ShadowBx account',
    heading: 'Sign-in method removed',
    intro: `Your ${strong('{{ .Provider }}')} account can no longer be used to sign in to ShadowBx as ${strong('{{ .Email }}')}.`,
    note: NOT_YOU,
  },
]

const codeBlock = () => `
                <p style="margin: 0 0 4px; text-align: center; font-size: 13px; color: ${FAINT}">
                  Your code
                </p>
                <p style="margin: 0 0 28px; text-align: center; font-size: 40px; font-weight: 800; letter-spacing: 10px; color: ${INK}; font-family: 'Courier New', Courier, monospace">
                  {{ .Token }}
                </p>
                <p style="margin: 0 0 28px; font-size: 13px; color: ${FAINT}; text-align: center">
                  This code expires in <strong style="color: ${MUTED}">${CODE_EXPIRY}</strong>. Do not share it with anyone.
                </p>`

const divider = `
                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 28px">
                  <tr>
                    <td style="border-top: 1px solid #f1f5f9; font-size: 0; line-height: 0">&nbsp;</td>
                  </tr>
                </table>`

const buttonBlock = ({ label, lead }) => `${
  lead
    ? `
                <p style="margin: 0 0 12px; font-size: 14px; color: ${MUTED}; text-align: center">${lead}</p>`
    : ''
}
                <table cellpadding="0" cellspacing="0" border="0" style="margin: 0 auto 28px">
                  <tr>
                    <td style="border-radius: 8px; background-color: ${BUTTON}">
                      <a href="{{ .ConfirmationURL }}" style="display: inline-block; padding: 14px 36px; font-size: 15px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 8px; letter-spacing: 0.1px">${label}</a>
                    </td>
                  </tr>
                </table>`

const footerLink = (href, label) =>
  `<a href="${href}" style="font-size: 12px; color: ${MUTED}; text-decoration: none; margin: 0 10px">${label}</a>`

export function render(email) {
  const parts = []
  if (email.code) parts.push(codeBlock())
  if (email.code && email.button) parts.push(divider)
  if (email.button) parts.push(buttonBlock(email.button))

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta http-equiv="X-UA-Compatible" content="IE=edge" />
    <title>${email.subject}</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, 'Helvetica Neue', Arial, sans-serif">
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f1f5f9; padding: 32px 16px">
      <tr>
        <td align="center">
          <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 24px rgba(0, 0, 0, 0.08)">
            <tr>
              <td style="background-color: ${HEADER}; padding: 28px 40px">
                <img src="${LOGO}" alt="ShadowBx" width="56" height="64" style="display: inline-block; vertical-align: middle; border-radius: 8px" />
                <span style="display: inline-block; vertical-align: middle; margin-left: 10px; font-size: 20px; font-weight: 700; color: #ffffff; letter-spacing: -0.3px">ShadowBx</span>
              </td>
            </tr>
            <tr>
              <td style="background-color: #ffffff; padding: 40px 40px 32px">
                <p style="margin: 0 0 8px; font-size: 22px; font-weight: 700; color: ${INK}; line-height: 1.3">
                  ${email.heading}
                </p>
                <p style="margin: 0 0 28px; font-size: 15px; color: ${MUTED}; line-height: 1.6">
                  ${email.intro}
                </p>${parts.join('')}
                <p style="margin: 0; font-size: 13px; color: ${FAINT}; text-align: center; line-height: 1.6">
                  ${email.note}
                </p>
              </td>
            </tr>
            <tr>
              <td style="background-color: #f8fafc; padding: 24px 40px; border-top: 1px solid #e2e8f0">
                <p style="margin: 0 0 12px; text-align: center">
                  ${footerLink(SUPPORT, 'Support')} &middot; ${footerLink(PRIVACY, 'Privacy Policy')} &middot; ${footerLink(TERMS, 'Terms of Service')}
                </p>
                <p style="margin: 0; text-align: center; font-size: 11px; color: #cbd5e1">
                  &copy; 2026 ShadowBx. All rights reserved.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
`
}
