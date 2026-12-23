// Forgot password (ITS-240): a 6-digit code by email, like sign-up's confirmation, so native
// needs no deep-link handling. The `recovery` email template shows {{ .Token }}.
import { getSupabase } from '@/lib/store/client'
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { SupabaseClient } from '@supabase/supabase-js'
import { classifyAuthError } from './authErrors'
import { DEFAULT_POLICY, policyError } from './usePasswordPolicy'

type Auth = Pick<SupabaseClient['auth'], 'resetPasswordForEmail' | 'verifyOtp' | 'updateUser'>

const defaultAuth = (): Auth => getSupabase().auth

/** Shown whether or not the address has an account, so the form can't be used to look emails up. */
export const resetSentMessage = (email: string) =>
  `If an account exists for ${email}, we've sent it a 6-digit code.`

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type RequestResetResult = { ok: true } | { ok: false; message: string }

/**
 * Ask Supabase to email a recovery code. Supabase answers the same for unknown addresses; the
 * only errors surfaced are ones that say nothing about the account (rate limit, offline).
 * Anything else still moves on to the code step, so no response differs by account.
 */
export async function requestPasswordReset(
  rawEmail: string,
  auth: Auth = defaultAuth()
): Promise<RequestResetResult> {
  const email = rawEmail.trim()
  if (!email) return { ok: false, message: 'Please enter your email.' }
  if (!EMAIL_RE.test(email)) return { ok: false, message: 'Please enter a valid email address.' }

  try {
    const { error } = await auth.resetPasswordForEmail(email)
    if (error) throw error
  } catch (err) {
    const { kind, message } = classifyAuthError(err, 'passwordReset.request')
    if (kind === 'rate_limited' || kind === 'network') return { ok: false, message }
  }
  return { ok: true }
}

export type ResetWithCodeInput = {
  email: string
  token: string
  password: string
  confirmPassword: string
}

export type ResetWithCodeResult =
  | { ok: true }
  /** stage 'input': nothing was sent. 'verify': the code was refused. 'update': signed in, but the new password wasn't saved. */
  | { ok: false; stage: 'input' | 'verify' | 'update'; message: string }

/** Check the code (which signs the user in with a recovery session), then set the new password. */
export async function resetPasswordWithCode(
  { email, token, password, confirmPassword }: ResetWithCodeInput,
  auth: Auth = defaultAuth()
): Promise<ResetWithCodeResult> {
  // Validate everything first: once the code is verified the user is signed in, so a password
  // the server would refuse shouldn't be found out after that.
  if (token.length !== 6)
    return { ok: false, stage: 'input', message: 'Enter the 6-digit code from the email.' }
  if (!password) return { ok: false, stage: 'input', message: 'Please enter a new password.' }
  const pwErr = policyError(password, DEFAULT_POLICY)
  if (pwErr) return { ok: false, stage: 'input', message: pwErr }
  if (password !== confirmPassword)
    return { ok: false, stage: 'input', message: 'Passwords do not match.' }

  try {
    const { error } = await auth.verifyOtp({ email: email.trim(), token, type: 'recovery' })
    if (error) throw error
  } catch (err) {
    return {
      ok: false,
      stage: 'verify',
      message: classifyAuthError(err, 'passwordReset.verify').message,
    }
  }

  try {
    const { error } = await auth.updateUser({ password })
    if (error) throw error
  } catch (err) {
    const code = (err as { code?: string } | null)?.code
    const message =
      code === 'same_password'
        ? "That's already your password. You're signed in."
        : code === 'weak_password'
          ? 'That password is too weak. Please choose another.'
          : classifyAuthError(err, 'passwordReset.update').message
    return { ok: false, stage: 'update', message }
  }

  AsyncStorage.setItem('cardmania:hasEverSignedIn', '1').catch(() => {})
  return { ok: true }
}
