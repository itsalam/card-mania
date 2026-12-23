import Logo from '@/assets/brand/shadowbx-logo.svg'
import { GradientBackground } from '@/components/Background'
import { Button as AppButton } from '@/components/ui/button'
import { TextField, TextFieldHandle } from '@/components/ui/input/base-input'
import { Separator } from '@/components/ui/separator'
import { Spinner } from '@/components/ui/spinner'
import { Text } from '@/components/ui/text/base-text'
import { ProfileSetupWizard } from '@/features/onboarding'
import { useUserStore } from '@/lib/store/useUserStore'
import { cn } from '@/lib/utils'
import { reportError } from '@/lib/utils/report-error'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Eye, EyeOff, Lock, RefreshCw, User } from 'lucide-react-native'
import { MotiView } from 'moti'
import { ComponentProps, useEffect, useRef, useState } from 'react'
import { TouchableOpacity, View } from 'react-native'
import { KeyboardAvoidingView } from 'react-native-keyboard-controller'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { G, Path } from 'react-native-svg'
import { Colors } from 'react-native-ui-lib'
import { CountryPicker } from './CountryPicker'
import { ForgotPasswordForm } from './ForgotPasswordForm'
import { OtpInput } from './OtpInput'
import { SignUpForm } from './SignUpForm'
import { classifyAuthError, isBlockingPhoneError } from './authErrors'
import { PillToggle } from './components'
import { COUNTRIES, Country, formatLocalNumber, isValidE164, toE164 } from './phoneUtils'
import { useEmailAuthFlow } from './useEmailAuthFlow'

// ── Auth gate ─────────────────────────────────────────────────────────────────

export function AuthGate({ children }: { children: React.ReactNode }) {
  const hydrated = useUserStore((s) => s.hydrated)
  const status = useUserStore((s) => s.status)
  const user = useUserStore((s) => s.user)
  const profileSetupComplete = useUserStore((s) => s.profileSetupComplete)

  const initializing =
    !hydrated || status === 'loading' || (!!user && profileSetupComplete === null)

  if (initializing)
    return (
      <SafeAreaView className="flex-1 items-center justify-center">
        <Spinner />
      </SafeAreaView>
    )
  if (!user || user.is_anonymous) return <SplashPage />
  if (!profileSetupComplete) return <ProfileSetupWizard />
  return <>{children}</>
}

// ── Shared primitives ─────────────────────────────────────────────────────────

const BaseButton = ({ className, ...props }: ComponentProps<typeof AppButton>) => (
  <AppButton variant="primary" size="lg" className={cn('w-full', className)} {...props} />
)

const GoogleSignInButton = () => (
  <BaseButton variant="secondary" disabled>
    <View className="w-5 h-5">
      <Svg viewBox="0 0 48 48">
        <Path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <Path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <Path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <Path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
        <Path fill="none" d="M0 0h48v48H0z" />
      </Svg>
    </View>
    <Text>Sign in with Google</Text>
  </BaseButton>
)

const FacebookSignInButton = () => (
  <BaseButton variant="secondary" disabled>
    <View className="w-5 h-5">
      <Svg viewBox="0 0 48 48" fill="#000000">
        <G id="SVGRepo_iconCarrier">
          <G fill="none" fillRule="evenodd">
            <G transform="translate(-200.000000, -160.000000)" fill="#4460A0">
              <Path d="M225.638355,208 L202.649232,208 C201.185673,208 200,206.813592 200,205.350603 L200,162.649211 C200,161.18585 201.185859,160 202.649232,160 L245.350955,160 C246.813955,160 248,161.18585 248,162.649211 L248,205.350603 C248,206.813778 246.813769,208 245.350955,208 L233.119305,208 L233.119305,189.411755 L239.358521,189.411755 L240.292755,182.167586 L233.119305,182.167586 L233.119305,177.542641 C233.119305,175.445287 233.701712,174.01601 236.70929,174.01601 L240.545311,174.014333 L240.545311,167.535091 C239.881886,167.446808 237.604784,167.24957 234.955552,167.24957 C229.424834,167.24957 225.638355,170.625526 225.638355,176.825209 L225.638355,182.167586 L219.383122,182.167586 L219.383122,189.411755 L225.638355,189.411755 L225.638355,208 Z" />
            </G>
          </G>
        </G>
      </Svg>
    </View>
    <Text>Sign in with Facebook</Text>
  </BaseButton>
)

// ── Splash / login page ───────────────────────────────────────────────────────

export function SplashPage({ initialSignUp }: { initialSignUp?: boolean }) {
  const { signInAnonymously, signInWithPhone, verifyPhoneOtp } = useUserStore()
  const [hasEverSignedIn, setHasEverSignedIn] = useState(false)
  useEffect(() => {
    AsyncStorage.getItem('cardmania:hasEverSignedIn').then((v: string | null) => {
      if (v) setHasEverSignedIn(true)
    })
  }, [])
  const isDev = process.env.NODE_ENV !== 'production'
  const insets = useSafeAreaInsets()

  // 'phone' is the primary / default view
  const [view, setView] = useState<'phone' | 'signup' | 'forgot'>('phone')

  // Main page tab
  const [mainTab, setMainTab] = useState<'phone' | 'email'>('phone')
  const [phoneOtpSent, setPhoneOtpSent] = useState(false)

  // Phone state
  const [isNewUser, setIsNewUser] = useState(false)
  const [country, setCountry] = useState<Country>(COUNTRIES[0])
  const [localNumber, setLocalNumber] = useState('')
  const [phoneCode, setPhoneCode] = useState('')
  const [resendCooldown, setResendCooldown] = useState(0)

  // Email auth — shared hook
  const emailFlow = useEmailAuthFlow()

  // Shared
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const direction = useRef<1 | -1>(1)
  const tabSwitchDir = useRef<1 | -1>(1)
  const passwordFieldRef = useRef<TextFieldHandle>(null)

  const showErrorContent = mainTab === 'email' ? emailFlow.error : error
  const maxDigits = country.format.split('').filter((c) => c === 'X').length
  const e164 = toE164(country.dial, localNumber)

  const shakeX = useSharedValue(0)
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shakeX.value }] }))
  const triggerShake = () => {
    shakeX.value = withSequence(
      withTiming(-10, { duration: 45 }),
      withTiming(10, { duration: 45 }),
      withTiming(-8, { duration: 45 }),
      withTiming(8, { duration: 45 }),
      withTiming(0, { duration: 45 })
    )
  }

  // Shake the email form whenever a new error lands (validation or a failed sign-in).
  useEffect(() => {
    if (emailFlow.error) triggerShake()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emailFlow.error])

  useEffect(() => {
    if (resendCooldown <= 0) return
    const id = setInterval(() => setResendCooldown((n) => n - 1), 1000)
    return () => clearInterval(id)
  }, [resendCooldown])

  const goTo = (v: typeof view, dir: 1 | -1 = 1) => {
    direction.current = dir
    setError(null)
    if (v !== 'phone') {
      setPhoneOtpSent(false)
      setPhoneCode('')
      setIsNewUser(false)
    }
    setView(v)
  }

  // When the email flow detects a new user, navigate to the signup view
  useEffect(() => {
    if (emailFlow.signupEmail) {
      direction.current = 1
      setView('signup')
    }
  }, [emailFlow.signupEmail])

  const handleAnonSignIn = async () => {
    try {
      isDev && (await signInAnonymously())
    } catch (err) {
      reportError({ context: 'SplashPage.anonSignIn', error: err })
    }
  }

  const handleSendCode = async () => {
    setError(null)
    if (!isValidE164(e164)) {
      console.warn('[handleSendCode] invalid E.164', { raw: localNumber, dial: country.dial, e164 })
      setError('Please enter a valid phone number.')
      return
    }
    console.log('[handleSendCode] initiating sign-in OTP', { e164 })
    setLoading(true)
    try {
      await signInWithPhone(e164, false)
      setResendCooldown(60)
      setPhoneOtpSent(true)
    } catch (firstErr: any) {
      const msg = firstErr?.message ?? ''
      console.error('[handleSendCode] caught error', {
        message: msg,
        isBlocking: isBlockingPhoneError(msg),
      })
      if (isBlockingPhoneError(msg)) {
        setError(classifyAuthError(firstErr, 'SplashPage.sendCode').message)
      } else {
        // No account found — auto-create and still send OTP
        try {
          await signInWithPhone(e164, true)
          setIsNewUser(true)
          setResendCooldown(60)
          setPhoneOtpSent(true)
        } catch (createErr: any) {
          console.error('[handleSendCode] create error', { message: createErr?.message })
          setError(classifyAuthError(createErr, 'SplashPage.sendCode.create').message)
        }
      }
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyPhoneOtp = async (token: string) => {
    setError(null)
    console.log('[handleVerifyPhoneOtp] verifying', { e164, tokenLength: token.length })
    setLoading(true)
    try {
      await verifyPhoneOtp(e164, token)
    } catch (err: any) {
      console.error('[handleVerifyPhoneOtp] error', { message: err?.message })
      setPhoneCode('')
      setError(classifyAuthError(err, 'SplashPage.verifyOtp').message)
    } finally {
      setLoading(false)
    }
  }

  const handleResendPhoneOtp = async () => {
    if (resendCooldown > 0) return
    console.log('[handleResendPhoneOtp] resending OTP', { e164, isNewUser })
    try {
      await signInWithPhone(e164, isNewUser)
      setResendCooldown(60)
      setPhoneCode('')
      setError(null)
    } catch (err: any) {
      console.error('[handleResendPhoneOtp] error', { message: err?.message })
      setError(classifyAuthError(err, 'SplashPage.resendOtp').message)
    }
  }

  const handleResetPhoneOtp = () => {
    setPhoneOtpSent(false)
    setPhoneCode('')
    setIsNewUser(false)
    setError(null)
  }

  const handleSignIn = () => {
    emailFlow.handleSignIn()
  }

  // Shared logo node — flex:1 keeps it in the keyboard-avoiding flow so it moves with the form;
  // maxHeight caps the area so both screens place the logo at the same position.
  const logoNode = (
    <View
      style={[
        {
          flex: 1,
          alignItems: 'center',
          justifyContent: 'flex-end',
          maxHeight: '50%',
        },
      ]}
    >
      <MotiView
        from={{ opacity: 0, translateY: 60 }}
        animate={{ opacity: 1, translateY: 0 }}
        transition={{ type: 'spring', damping: 100, stiffness: 300, overshootClamping: true }}
        style={{
          width: '100%',
          height: '100%',
          justifyContent: 'center',
          alignItems: 'center',
          paddingTop: insets.top,
        }}
      >
        <Logo width={'100%'} height={'38%'} />
        <Text
          style={{
            fontFamily: 'Montserrat_700Bold',
            fontSize: 34,
            letterSpacing: -0.4,
            marginTop: 12,
          }}
        >
          ShadowBx
        </Text>
      </MotiView>
    </View>
  )

  const formWrapStyle = {
    alignItems: 'center' as const,
    paddingHorizontal: 32,
    gap: 16,
    width: '100%' as const,
    paddingBottom: 32,
  }

  // ── Forgot password (ITS-240) ───────────────────────────────────────────────
  if (view === 'forgot') {
    return (
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <GradientBackground style={{ flex: 1 }}>
          {logoNode}
          <View style={{ paddingHorizontal: 32 }}>
            <ForgotPasswordForm
              initialEmail={emailFlow.email.trim() || undefined}
              onBack={() => goTo('phone', -1)}
            />
          </View>
        </GradientBackground>
      </KeyboardAvoidingView>
    )
  }

  // ── Sign-up ──────────────────────────────────────────────────────────────────
  if (view === 'signup') {
    return (
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <GradientBackground style={{ flex: 1 }}>
          {logoNode}
          {/* No fixed height — the form sizes to its own content (e.g. the
              password strength gauge expanding) and the logo above shrinks
              to make room, instead of clipping or requiring a scroll. */}
          <View style={{ paddingHorizontal: 24 }}>
            <SignUpForm
              initialEmail={emailFlow.signupEmail ?? undefined}
              onBack={() => {
                emailFlow.clearSignupEmail()
                emailFlow.resetToEmailStep()
                goTo('phone', -1)
              }}
              onPhone={(phoneE164) => {
                const matched =
                  COUNTRIES.reduce<Country | null>((best, c) => {
                    if (phoneE164.startsWith(c.dial)) {
                      if (!best || c.dial.length > best.dial.length) return c
                    }
                    return best
                  }, null) ?? COUNTRIES[0]
                setCountry(matched)
                setLocalNumber(phoneE164.slice(matched.dial.length))
                setMainTab('phone')
                goTo('phone', -1)
              }}
            />
          </View>
        </GradientBackground>
      </KeyboardAvoidingView>
    )
  }

  // ── Main page (phone + email inline) ─────────────────────────────────────────
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <GradientBackground style={{ flex: 1 }}>
        {logoNode}

        {/* Form — sits at the bottom */}
        <MotiView
          from={{ opacity: 0, translateX: direction.current * 40 }}
          animate={{ opacity: 1, translateX: 0 }}
          transition={{ type: 'spring', damping: 20, stiffness: 260, mass: 0.9 }}
          style={formWrapStyle}
        >
          {/* Header */}
          <View
            style={{
              width: '100%',
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
            }}
          >
            <View style={{ gap: 2 }}>
              <Text
                style={{
                  color: Colors.$textDefault,
                  fontSize: 24,
                  lineHeight: 26,
                  fontWeight: 'bold',
                }}
              >
                {isNewUser && phoneOtpSent
                  ? "Looks like you're new here"
                  : hasEverSignedIn
                    ? 'Welcome back,'
                    : 'Welcome to ShadowBx'}
              </Text>
              <Text style={{ color: Colors.$textNeutral, fontSize: 13 }}>
                {isNewUser && phoneOtpSent
                  ? `A new account will be created for ${e164}.`
                  : hasEverSignedIn
                    ? 'Sign in to continue.'
                    : 'Enter your preferred sign-in method.'}
              </Text>
            </View>
          </View>

          <PillToggle
            value={mainTab}
            onChange={(tab) => {
              tabSwitchDir.current = tab === 'email' ? 1 : -1
              setMainTab(tab)
              setError(null)
              setPhoneOtpSent(false)
              setPhoneCode('')
              emailFlow.resetToEmailStep()
            }}
          />

          {/* ── Tab content (animates on tab switch) ── */}

          <MotiView
            key={mainTab}
            from={{ opacity: 0, translateX: tabSwitchDir.current * 30 }}
            animate={{ opacity: 1, translateX: 0 }}
            transition={{ type: 'spring', damping: 22, stiffness: 270, mass: 0.9 }}
            style={{ width: '100%', gap: 8 }}
          >
            {mainTab === 'phone' && !phoneOtpSent && (
              <TextField
                testID="phone_input"
                leadingAccessory={
                  <CountryPicker
                    selected={country}
                    onSelect={(c) => {
                      setCountry(c)
                      setLocalNumber('')
                    }}
                  />
                }
                placeholder="Phone number"
                value={formatLocalNumber(localNumber, country.format)}
                onChangeText={(v) => {
                  setError(null)
                  setLocalNumber(v.replace(/\D/g, '').slice(0, maxDigits))
                }}
                keyboardType="phone-pad"
                autoCapitalize="none"
                autoCorrect={false}
                floatingPlaceholder
                containerStyle={{
                  backgroundColor: Colors.rgba(Colors.$backgroundElevated, 0.4),
                  minHeight: 60,
                  width: '100%',
                }}
              />
            )}

            {mainTab === 'phone' && phoneOtpSent && (
              <MotiView
                from={{ opacity: 0, translateX: 20 }}
                animate={{ opacity: 1, translateX: 0 }}
                transition={{ type: 'spring', damping: 20, stiffness: 260, mass: 0.9 }}
                style={{ width: '100%', gap: 16, alignItems: 'center' }}
              >
                <View
                  style={{
                    width: '100%',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <Text style={{ color: Colors.rgba(Colors.$textDefault, 0.6), fontSize: 13 }}>
                    Code sent to{' '}
                    <Text style={{ color: Colors.$textDefault, fontWeight: '600' }}>{e164}</Text>
                  </Text>
                  <TouchableOpacity onPress={handleResetPhoneOtp}>
                    <Text style={{ color: Colors.rgba(Colors.$textDefault, 0.5), fontSize: 13 }}>
                      Change
                    </Text>
                  </TouchableOpacity>
                </View>
                <OtpInput
                  value={phoneCode}
                  onChange={setPhoneCode}
                  onComplete={handleVerifyPhoneOtp}
                />
                <TouchableOpacity
                  onPress={handleResendPhoneOtp}
                  disabled={resendCooldown > 0}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
                >
                  <RefreshCw
                    size={14}
                    color={
                      resendCooldown > 0
                        ? Colors.rgba(Colors.$textDefault, 0.3)
                        : Colors.$textDefault
                    }
                  />
                  <Text
                    style={{
                      color:
                        resendCooldown > 0
                          ? Colors.rgba(Colors.$textDefault, 0.3)
                          : Colors.$textDefault,
                      fontSize: 13,
                    }}
                  >
                    {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend code'}
                  </Text>
                </TouchableOpacity>
              </MotiView>
            )}
            {emailFlow.emailStep === 'password' && (
              <TouchableOpacity
                onPress={emailFlow.resetToEmailStep}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
                <Text style={{ color: Colors.$textGeneral, fontSize: 13 }}>← Change email</Text>
              </TouchableOpacity>
            )}
            {mainTab === 'email' && (
              <Animated.View style={[{ width: '100%', gap: 8 }, shakeStyle]}>
                <TextField
                  testID="email_input"
                  leadingAccessory={
                    <User size={20} onPress={handleAnonSignIn} color={Colors.$textPrimary} />
                  }
                  placeholder="Email"
                  value={emailFlow.email}
                  onChangeText={(t) => {
                    emailFlow.setEmail(t)
                    if (emailFlow.error) emailFlow.setError(null)
                  }}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  showClearButton
                  floatingPlaceholder
                  returnKeyType={emailFlow.emailStep === 'password' ? 'next' : 'done'}
                  onSubmitEditing={() => {
                    if (emailFlow.emailStep === 'password') {
                      passwordFieldRef.current?.focus()
                    } else {
                      emailFlow.handleContinue()
                    }
                  }}
                  accentColor={emailFlow.error ? Colors.$textDanger : undefined}
                  containerStyle={{
                    backgroundColor: Colors.rgba(Colors.$backgroundElevated, 0.4),
                  }}
                />
                {emailFlow.emailStep === 'password' && (
                  <MotiView
                    from={{ opacity: 0, translateY: -8 }}
                    animate={{ opacity: 1, translateY: 0 }}
                    transition={{ type: 'spring', damping: 20, stiffness: 260, mass: 0.9 }}
                    style={{ gap: 8 }}
                  >
                    <TextField
                      ref={passwordFieldRef}
                      leadingAccessory={<Lock size={20} color={Colors.$textPrimary} />}
                      trailingAccessory={
                        <TouchableOpacity
                          onPress={() => emailFlow.setShowPassword(!emailFlow.showPassword)}
                          accessibilityLabel={
                            emailFlow.showPassword ? 'Hide password' : 'Show password'
                          }
                          style={{
                            alignContent: 'center',
                            justifyContent: 'center',
                            paddingHorizontal: 4,
                          }}
                        >
                          {emailFlow.showPassword ? (
                            <EyeOff size={20} color={Colors.$textPrimary} />
                          ) : (
                            <Eye size={20} color={Colors.$textPrimary} />
                          )}
                        </TouchableOpacity>
                      }
                      placeholder="Password"
                      value={emailFlow.password}
                      onChangeText={(t) => {
                        emailFlow.setPassword(t)
                        if (emailFlow.error) emailFlow.setError(null)
                      }}
                      secureTextEntry={!emailFlow.showPassword}
                      autoCapitalize="none"
                      floatingPlaceholder
                      returnKeyType="done"
                      onSubmitEditing={handleSignIn}
                      accentColor={emailFlow.error ? Colors.$textDanger : undefined}
                      containerStyle={{
                        backgroundColor: Colors.rgba(Colors.$backgroundElevated, 0.4),
                        minHeight: 60,
                      }}
                    />
                    <TouchableOpacity
                      testID="forgot_password_link"
                      onPress={() => goTo('forgot')}
                      accessibilityRole="link"
                      style={{ alignSelf: 'flex-end', paddingVertical: 4 }}
                    >
                      <Text style={{ color: Colors.$textPrimary, fontSize: 13, fontWeight: '600' }}>
                        Forgot password?
                      </Text>
                    </TouchableOpacity>
                  </MotiView>
                )}
              </Animated.View>
            )}
          </MotiView>

          {/* Error + CTA */}
          <View style={{ alignItems: 'center', width: '100%' }}>
            <MotiView
              animate={{
                opacity: showErrorContent ? 1 : 0,
                translateY: showErrorContent ? 0 : -6,
                minHeight: showErrorContent ? 20 : 0,
              }}
              transition={{ type: 'timing', duration: 180 }}
              style={{ width: '100%', justifyContent: 'center' }}
              pointerEvents="none"
            >
              {showErrorContent && (
                <Text
                  className="text-sm text-center w-full px-4"
                  style={{ color: Colors.$textDanger }}
                >
                  {mainTab === 'email' ? (emailFlow.error ?? '') : (error ?? '')}
                </Text>
              )}
            </MotiView>
            {mainTab === 'phone' && !phoneOtpSent && (
              <BaseButton onPress={handleSendCode} disabled={loading || !localNumber.trim()}>
                {loading ? 'Sending code…' : 'Send code'}
              </BaseButton>
            )}
            {mainTab === 'phone' && phoneOtpSent && (
              <BaseButton
                onPress={() => phoneCode.length === 6 && handleVerifyPhoneOtp(phoneCode)}
                disabled={loading || phoneCode.length < 6}
              >
                {loading ? 'Verifying…' : 'Verify'}
              </BaseButton>
            )}
            {mainTab === 'email' && emailFlow.emailStep === 'email' && (
              <BaseButton
                onPress={() => {
                  if (!emailFlow.email.trim()) {
                    emailFlow.setError('Please enter your email.')
                    return
                  }
                  emailFlow.handleContinue()
                }}
                disabled={emailFlow.loading}
              >
                {emailFlow.loading ? 'Checking…' : 'Continue'}
              </BaseButton>
            )}
            {mainTab === 'email' && emailFlow.emailStep === 'password' && (
              <BaseButton onPress={() => handleSignIn()} disabled={emailFlow.loading}>
                {emailFlow.loading ? 'Signing in…' : 'Sign in'}
              </BaseButton>
            )}
          </View>

          {/* Divider */}
          {emailFlow.emailStep === 'email' && mainTab !== 'phone' && !phoneOtpSent && (
            <View style={{ gap: 8, width: '100%' }}>
              <View className="w-full flex flex-row items-center gap-6 justify-center">
                <Separator orientation="horizontal" className="flex-1" />
                <Text>or</Text>
                <Separator orientation="horizontal" className="flex-1" />
              </View>

              <GoogleSignInButton />
              <FacebookSignInButton />
            </View>
          )}
        </MotiView>
      </GradientBackground>
    </KeyboardAvoidingView>
  )
}
