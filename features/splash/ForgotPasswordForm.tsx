// Forgot password (ITS-240), shared by the native sign-in (features/splash) and the web sign-in
// modal (features/web/AuthModal.tsx). Two steps: the email address, then the emailed 6-digit
// code with the new password on one screen.
//
// Design references (Mobbin):
// - Yami, Resetting password: the code boxes and the new password together on one "Reset
//   Password" screen, with a resend timer under the intro.
//   https://mobbin.com/flows/5318480a-f06e-480d-8b87-2dcc0c35e11b
// - DeepSeek, Resetting password: a "Forgotten password?" text link under the password field.
//   https://mobbin.com/flows/4e965131-d910-4dd6-92f7-02ec8a93df0e
// - Afterpay, Resetting password: "Enter the code we sent to <email>" intro, resend as a link.
//   https://mobbin.com/flows/17413c96-c7d3-4cc7-8c73-fa8c6eb385b7
import { Button as AppButton } from '@/components/ui/button'
import { HeaderTitle } from '@/components/ui/header-title'
import { TextField, TextFieldHandle } from '@/components/ui/input/base-input'
import { Text } from '@/components/ui/text/base-text'
import { AtSign, ChevronLeft, Eye, EyeOff, Lock, RefreshCw } from 'lucide-react-native'
import { MotiView } from 'moti'
import { useEffect, useRef, useState } from 'react'
import { TouchableOpacity, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { OtpInput } from './OtpInput'
import { PasswordStrengthGauge } from './PasswordStrengthGauge'
import { requestPasswordReset, resetPasswordWithCode, resetSentMessage } from './passwordReset'
import { DEFAULT_POLICY } from './usePasswordPolicy'

const RESEND_SECONDS = 60

type Props = {
  initialEmail?: string
  /** Back to the sign-in form. */
  onBack: () => void
  /** The new password is saved and the user is signed in. */
  onSuccess?: () => void
}

const fieldStyle = () => ({
  backgroundColor: Colors.rgba(Colors.$backgroundElevated, 0.4),
  width: '100%' as const,
})

export function ForgotPasswordForm({ initialEmail, onBack, onSuccess }: Props) {
  const [step, setStep] = useState<'email' | 'reset'>('email')
  const [email, setEmail] = useState(initialEmail ?? '')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [passwordFocused, setPasswordFocused] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [signedIn, setSignedIn] = useState(false)
  const passwordRef = useRef<TextFieldHandle>(null)
  const confirmRef = useRef<TextFieldHandle>(null)

  useEffect(() => {
    if (resendCooldown <= 0) return
    const id = setInterval(() => setResendCooldown((n) => n - 1), 1000)
    return () => clearInterval(id)
  }, [resendCooldown])

  const handleSendCode = async () => {
    setError(null)
    setLoading(true)
    try {
      const result = await requestPasswordReset(email)
      if (!result.ok) return setError(result.message)
      setResendCooldown(RESEND_SECONDS)
      setStep('reset')
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    if (resendCooldown > 0) return
    // Start the timer straight away so the link reacts to the tap.
    setResendCooldown(RESEND_SECONDS)
    setError(null)
    const result = await requestPasswordReset(email)
    if (!result.ok) {
      setResendCooldown(0)
      setError(result.message)
    } else {
      setCode('')
    }
  }

  const handleReset = async () => {
    setError(null)
    setLoading(true)
    try {
      const result = await resetPasswordWithCode({ email, token: code, password, confirmPassword })
      if (result.ok) return onSuccess?.()
      if (result.stage === 'verify') setCode('')
      // On 'update' the code worked, so the user is signed in with their old password: say so,
      // and let them carry on rather than enter the code again.
      if (result.stage === 'update') setSignedIn(true)
      setError(result.message)
    } finally {
      setLoading(false)
    }
  }

  const backButton = (
    <TouchableOpacity
      onPress={step === 'reset' ? () => (setStep('email'), setError(null), setCode('')) : onBack}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: Colors.rgba(Colors.$textDefault, 0.25),
        alignSelf: 'flex-start',
      }}
      accessibilityLabel={step === 'reset' ? 'Back to email' : 'Back to sign in'}
    >
      <ChevronLeft size={13} color={Colors.$textDefault} />
      <Text style={{ color: Colors.$textDefault, fontSize: 13 }}>
        {step === 'reset' ? 'Change email' : 'Sign in'}
      </Text>
    </TouchableOpacity>
  )

  const errorText = error ? (
    <Text
      testID="forgot_password_error"
      style={{ color: Colors.$textDanger, fontSize: 14, textAlign: 'center', width: '100%' }}
    >
      {error}
    </Text>
  ) : null

  return (
    <MotiView
      key={step}
      from={{ opacity: 0, translateX: 40 }}
      animate={{ opacity: 1, translateX: 0 }}
      transition={{ type: 'spring', damping: 20, stiffness: 260, mass: 0.9 }}
      style={{ gap: 16, alignItems: 'center', width: '100%', paddingBottom: 32 }}
    >
      {backButton}
      <HeaderTitle
        size="page"
        align="left"
        title={step === 'email' ? 'Forgot password?' : 'Reset password'}
        caption={step === 'email' ? 'Account recovery' : 'Step 2 of 2'}
        style={{ width: '100%' }}
      />

      {step === 'email' ? (
        <>
          <Text style={{ color: Colors.$textNeutral, fontSize: 14, lineHeight: 20, width: '100%' }}>
            Enter the email you signed up with and we&apos;ll send you a code to choose a new
            password.
          </Text>
          <TextField
            testID="forgot_password_email"
            leadingAccessory={<AtSign size={20} color={Colors.$textPrimary} />}
            placeholder="Email"
            value={email}
            onChangeText={(v) => {
              setEmail(v)
              if (error) setError(null)
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            floatingPlaceholder
            returnKeyType="send"
            onSubmitEditing={handleSendCode}
            accentColor={error ? Colors.$textDanger : undefined}
            containerStyle={{ ...fieldStyle(), minHeight: 60 }}
          />
          {errorText}
          <AppButton
            variant="primary"
            size="lg"
            onPress={handleSendCode}
            disabled={loading}
            className="w-full"
          >
            {loading ? 'Sending code…' : 'Send code'}
          </AppButton>
        </>
      ) : (
        <>
          <Text
            testID="forgot_password_sent"
            style={{ color: Colors.$textNeutral, fontSize: 14, lineHeight: 20, width: '100%' }}
          >
            {resetSentMessage(email.trim())} Enter it below with your new password.
          </Text>
          <OtpInput
            value={code}
            onChange={setCode}
            onComplete={() => passwordRef.current?.focus()}
          />
          <TouchableOpacity
            onPress={handleResend}
            disabled={resendCooldown > 0}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
          >
            <RefreshCw
              size={14}
              color={resendCooldown > 0 ? Colors.$textDisabled : Colors.$textNeutral}
            />
            <Text
              style={{
                color: resendCooldown > 0 ? Colors.$textDisabled : Colors.$textNeutral,
                fontSize: 13,
              }}
            >
              {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend code'}
            </Text>
          </TouchableOpacity>
          <View style={{ width: '100%', gap: 10 }}>
            <TextField
              ref={passwordRef}
              testID="forgot_password_new"
              leadingAccessory={<Lock size={20} color={Colors.$textPrimary} />}
              trailingAccessory={
                <TouchableOpacity
                  onPress={() => setShowPassword((v) => !v)}
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  style={{ paddingHorizontal: 4 }}
                >
                  {showPassword ? (
                    <EyeOff size={20} color={Colors.$textPrimary} />
                  ) : (
                    <Eye size={20} color={Colors.$textPrimary} />
                  )}
                </TouchableOpacity>
              }
              placeholder="New password"
              value={password}
              onChangeText={(v) => {
                setPassword(v)
                if (error) setError(null)
              }}
              onFocus={() => setPasswordFocused(true)}
              onBlur={() => setPasswordFocused(false)}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              floatingPlaceholder
              returnKeyType="next"
              onSubmitEditing={() => confirmRef.current?.focus()}
              containerStyle={fieldStyle()}
            />
            <PasswordStrengthGauge
              password={password}
              policy={DEFAULT_POLICY}
              focused={passwordFocused}
            />
            <TextField
              ref={confirmRef}
              testID="forgot_password_confirm"
              leadingAccessory={<Lock size={20} color={Colors.$textPrimary} />}
              placeholder="Confirm new password"
              value={confirmPassword}
              onChangeText={(v) => {
                setConfirmPassword(v)
                if (error) setError(null)
              }}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              floatingPlaceholder
              returnKeyType="done"
              onSubmitEditing={handleReset}
              accentColor={
                confirmPassword && password !== confirmPassword ? Colors.$textDanger : undefined
              }
              containerStyle={fieldStyle()}
            />
          </View>
          {errorText}
          <AppButton
            variant="primary"
            size="lg"
            onPress={signedIn ? () => onSuccess?.() : handleReset}
            disabled={loading || (!signedIn && code.length < 6)}
            className="w-full"
          >
            {signedIn ? 'Continue' : loading ? 'Saving…' : 'Set new password'}
          </AppButton>
        </>
      )}
    </MotiView>
  )
}
