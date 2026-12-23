import {
  requestPasswordReset,
  resetPasswordWithCode,
  resetSentMessage,
} from '@/features/splash/passwordReset'

const STRONG = 'Correct-Horse-9'

function fakeAuth(overrides: Partial<Record<'reset' | 'verify' | 'update', unknown>> = {}) {
  return {
    resetPasswordForEmail: jest
      .fn()
      .mockResolvedValue({ data: {}, error: overrides.reset ?? null }),
    verifyOtp: jest
      .fn()
      .mockResolvedValue({ data: { session: {} }, error: overrides.verify ?? null }),
    updateUser: jest.fn().mockResolvedValue({ data: {}, error: overrides.update ?? null }),
  }
}

describe('requestPasswordReset', () => {
  it('sends the trimmed email to resetPasswordForEmail', async () => {
    const auth = fakeAuth()
    await expect(requestPasswordReset('  someone@example.com ', auth as any)).resolves.toEqual({
      ok: true,
    })
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('someone@example.com')
  })

  it('validates the address before calling Supabase', async () => {
    const auth = fakeAuth()
    expect(await requestPasswordReset('', auth as any)).toMatchObject({ ok: false })
    expect(await requestPasswordReset('not-an-email', auth as any)).toMatchObject({ ok: false })
    expect(auth.resetPasswordForEmail).not.toHaveBeenCalled()
  })

  it('moves on for errors that could reveal whether an account exists', async () => {
    const auth = fakeAuth({ reset: { code: 'user_not_found', message: 'User not found' } })
    expect(await requestPasswordReset('someone@example.com', auth as any)).toEqual({ ok: true })
  })

  it('surfaces rate limits, which say nothing about the account', async () => {
    const auth = fakeAuth({
      reset: { code: 'over_email_send_rate_limit', message: 'rate limit exceeded' },
    })
    const res = await requestPasswordReset('someone@example.com', auth as any)
    expect(res).toMatchObject({ ok: false, message: expect.stringMatching(/too many/i) })
  })

  it('uses the same confirmation wording for every address', () => {
    expect(resetSentMessage('a@example.com')).toBe(
      "If an account exists for a@example.com, we've sent it a 6-digit code."
    )
  })
})

describe('resetPasswordWithCode', () => {
  const input = {
    email: ' someone@example.com ',
    token: '123456',
    password: STRONG,
    confirmPassword: STRONG,
  }

  it('verifies the recovery code, then sets the new password', async () => {
    const auth = fakeAuth()
    expect(await resetPasswordWithCode(input, auth as any)).toEqual({ ok: true })
    expect(auth.verifyOtp).toHaveBeenCalledWith({
      email: 'someone@example.com',
      token: '123456',
      type: 'recovery',
    })
    expect(auth.updateUser).toHaveBeenCalledWith({ password: STRONG })
    expect(auth.verifyOtp.mock.invocationCallOrder[0]).toBeLessThan(
      auth.updateUser.mock.invocationCallOrder[0]
    )
  })

  it.each([
    ['a short code', { token: '123' }],
    ['a weak password', { password: 'short', confirmPassword: 'short' }],
    ['mismatched passwords', { confirmPassword: 'Something-Else-1' }],
  ])('rejects %s without verifying the code', async (_label, patch) => {
    const auth = fakeAuth()
    const res = await resetPasswordWithCode({ ...input, ...patch }, auth as any)
    expect(res).toMatchObject({ ok: false, stage: 'input' })
    expect(auth.verifyOtp).not.toHaveBeenCalled()
  })

  it('reports a bad code and leaves the password alone', async () => {
    const auth = fakeAuth({ verify: { code: 'otp_expired', message: 'Token has expired' } })
    const res = await resetPasswordWithCode(input, auth as any)
    expect(res).toEqual({
      ok: false,
      stage: 'verify',
      message: 'Incorrect or expired code. Please try again.',
    })
    expect(auth.updateUser).not.toHaveBeenCalled()
  })

  it('explains when the new password is the old one', async () => {
    const auth = fakeAuth({ update: { code: 'same_password', message: 'same' } })
    const res = await resetPasswordWithCode(input, auth as any)
    expect(res).toMatchObject({ ok: false, stage: 'update' })
    expect((res as { message: string }).message).toMatch(/already your password/)
  })
})
