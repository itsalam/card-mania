import {
  AddressDraft,
  DraftErrors,
  emptyDraft,
  useSaveAddress,
  validateDraft,
} from '@/client/addresses'
import { startPayoutOnboarding } from '@/client/payments/payouts'
import { GradientBackground } from '@/components/Background'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/input/base-input'
import { Text } from '@/components/ui/text/base-text'
import { AddressForm } from '@/features/addresses/AddressForm'
import { useOnboardingStore } from '@/features/onboarding/OnboardingProvider'
import {
  PAYOUTS_STEP_INTRO,
  PAYOUTS_STEP_TITLE,
  PayoutsStepPoints,
} from '@/features/onboarding/PayoutsStep'
import { AvatarPicker } from '@/features/profile/components/AvatarPicker'
import { ShareLocationToggle } from '@/features/profile/components/ShareLocationToggle'
import LocationPicker from '@/features/settings/components/location-picker'
import { PasswordStrengthGauge } from '@/features/splash/PasswordStrengthGauge'
import { DEFAULT_POLICY, policyError } from '@/features/splash/usePasswordPolicy'
import { useUserStore } from '@/lib/store/useUserStore'
import { reportError } from '@/lib/utils/report-error'
import { AlertCircle, Eye, EyeOff, Lock, MapPin, Star, TrendingUp } from 'lucide-react-native'
import { MotiTransitionProp, MotiView } from 'moti'
import { useRef, useState } from 'react'
import { TouchableOpacity, View } from 'react-native'
import { BorderRadiuses, Colors } from 'react-native-ui-lib'

// Steps 0–5 for everyone; traders also get step 6, setting up payouts (ITS-149).
const ADDRESS_STEP = 5
const PAYOUTS_STEP = 6
const isDev = process.env.NODE_ENV !== 'production'
const PAGE_TRANSITION: MotiTransitionProp = {
  translateX: {
    type: 'spring',
    mass: 0.5,
    damping: 40,
    stiffness: 180,
    overshootClamping: true,
  },
}

// ── Step dots ─────────────────────────────────────────────────────────────────

function StepDots({ current, total }: { current: number; total: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {Array.from({ length: total }).map((_, i) => (
        <View
          key={i}
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor:
              i === current
                ? (Colors.$backgroundPrimaryHeavy ?? '#fff')
                : Colors.rgba(Colors.$backgroundElevated ?? '#fff', 0.4),
          }}
        />
      ))}
    </View>
  )
}

// ── Collector type chip ───────────────────────────────────────────────────────

type CollectorChipProps = {
  label: string
  description: string
  icon: React.ReactNode
  active: boolean
  onPress: () => void
}

function CollectorChip({ label, description, icon, active, onPress }: CollectorChipProps) {
  const borderColor = active
    ? (Colors.$backgroundPrimaryHeavy ?? '#fff')
    : Colors.rgba(Colors.$backgroundElevated ?? '#fff', 0.3)
  const bgColor = active
    ? Colors.rgba(Colors.$backgroundPrimaryHeavy ?? '#fff', 0.15)
    : Colors.rgba(Colors.$backgroundElevated ?? '#fff', 0.05)
  return (
    <TouchableOpacity
      onPress={onPress}
      style={{
        flexDirection: 'column',
        gap: 8,
        paddingVertical: 16,
        paddingHorizontal: 16,
        borderRadius: 14,
        borderWidth: 2,
        borderColor,
        backgroundColor: bgColor,
      }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: active }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {icon}
        <Text className="text-base font-semibold">{label}</Text>
      </View>
      <Text
        style={{
          color: Colors.rgba(Colors.$textDefault, active ? 0.85 : 0.5),
          fontSize: 13,
          lineHeight: 18,
        }}
      >
        {description}
      </Text>
    </TouchableOpacity>
  )
}

// ── Wizard ────────────────────────────────────────────────────────────────────

export function ProfileSetupWizard() {
  const { user, profile, updateProfile, setProfileSetupComplete, setPassword } = useUserStore()

  // The email sign-up flow already collects a password (SignUpForm) — only
  // phone (and other passwordless) sign-ups still need the password step here.
  const skipPasswordStep = user?.app_metadata?.provider === 'email'
  const firstStep = skipPasswordStep ? 1 : 0

  const [step, setStep] = useState(firstStep)
  const direction = useRef<1 | -1>(1)

  // Step 0 — password
  const [password, setPasswordValue] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [passwordFocused, setPasswordFocused] = useState(false)

  // Steps 1–5 — profile
  const [displayName, setDisplayName] = useState(profile?.display_name ?? '')
  const [username, setUsername] = useState(
    profile?.username ? profile.username.replace(/^@/, '') : ''
  )
  const [bio, setBio] = useState(profile?.bio ?? '')
  const [isHobbyist, setIsHobbyist] = useState(profile?.is_hobbyiest ?? false)
  const [isTrader, setIsTrader] = useState(profile?.is_seller ?? false)
  const [address, setAddress] = useState<AddressDraft>(emptyDraft())
  const [addrErrors, setAddrErrors] = useState<DraftErrors>({})
  const saveAddress = useSaveAddress()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Set once the profile and address are saved, so retrying the payouts step doesn't save twice.
  const saved = useRef(false)

  const lastStep = isTrader ? PAYOUTS_STEP : ADDRESS_STEP

  const startTour = () => setTimeout(() => useOnboardingStore.getState().start(), 900)

  const handleSkipAll = async () => {
    await setProfileSetupComplete(true)
    startTour()
  }

  const handleNext = async () => {
    if (step === 0) {
      const pwErr = policyError(password, DEFAULT_POLICY)
      if (pwErr) return setError(pwErr)
      if (password !== confirmPassword) return setError('Passwords do not match.')
      setSaving(true)
      try {
        await setPassword(password)
      } catch (err: any) {
        setError(err?.message ?? 'Failed to set password. Please try again.')
        setSaving(false)
        return
      } finally {
        setSaving(false)
      }
    }
    if (step === 1) {
      if (!displayName.trim()) return setError('Please enter a display name.')
      if (!username.trim()) return setError('Please enter a handle.')
      if (!/^[a-z0-9_]+$/.test(username.trim()))
        return setError('Handle can only contain lowercase letters, numbers, and underscores.')
    }
    if (step === ADDRESS_STEP && !checkAddress()) return
    setError(null)
    direction.current = 1
    setStep((s) => s + 1)
  }

  const handleBack = () => {
    setError(null)
    direction.current = -1
    setStep((s) => s - 1)
  }

  // The address step is optional: an untouched form is skipped, a started one must be valid.
  // It's saved to the user's addresses (ITS-151), not the public profile.
  const checkAddress = () => {
    const draft = {
      ...address,
      recipient_name: address.recipient_name.trim() || displayName.trim(),
    }
    const wantsAddress = draft.line1.trim().length > 0
    if (wantsAddress) {
      const errs = validateDraft(draft)
      setAddrErrors(errs)
      if (Object.keys(errs).length) {
        setError('Check the shipping address, or clear the street to skip it.')
        return null
      }
    }
    return { draft, wantsAddress }
  }

  // Skipping the address step clears whatever was typed there.
  const handleSkip = () => {
    if (step === ADDRESS_STEP) {
      setAddress(emptyDraft())
      setAddrErrors({})
    }
    if (step === lastStep) return handleFinish({ skipAddress: step === ADDRESS_STEP })
    setError(null)
    direction.current = 1
    setStep((s) => s + 1)
  }

  const handleFinish = async ({ skipAddress = false, setUpPayouts = false } = {}) => {
    const checked = skipAddress ? { draft: null, wantsAddress: false } : checkAddress()
    if (!checked) return
    setError(null)
    setSaving(true)
    try {
      if (!saved.current) {
        await updateProfile({
          display_name: displayName.trim(),
          username: username.trim().toLowerCase(),
          bio: bio.trim() || null,
          is_hobbyiest: isHobbyist,
          is_seller: isTrader,
        })
        if (checked.wantsAddress && checked.draft)
          await saveAddress.mutateAsync({ draft: checked.draft })
        saved.current = true
      }
    } catch (err: any) {
      setError(err?.message ?? 'Failed to save profile. Please try again.')
      setSaving(false)
      return
    }
    if (!setUpPayouts) {
      await setProfileSetupComplete(true)
      return startTour()
    }
    // Setup is finished once Stripe's link exists, so closing the app mid-onboarding doesn't
    // bring the wizard back. Settings → Payouts and the Home card pick up where the seller
    // stopped. If the link can't be made, the wizard is still here to say so.
    try {
      await startPayoutOnboarding({ beforeOpen: () => setProfileSetupComplete(true) })
      startTour()
    } catch (error) {
      reportError({ context: 'ProfileSetup.payouts', error })
      setError('Couldn’t open Stripe. Try again, or set up payouts later in Settings.')
      setSaving(false)
    }
  }

  const fieldStyle = { backgroundColor: Colors.rgba(Colors.$backgroundElevated, 0.4) }

  return (
    <GradientBackground>
      <MotiView
        key={step}
        from={{ opacity: 0, translateX: direction.current * 30 }}
        animate={{ opacity: 1, translateX: 0 }}
        exit={{ opacity: 0, translateX: direction.current * -30 }}
        transition={PAGE_TRANSITION}
        style={{
          flex: 1,
          width: '100%',
          paddingHorizontal: 32,
          gap: 20,
          flexDirection: 'column',
          alignItems: 'stretch',
          justifyContent: 'center',
        }}
      >
        {isDev && (
          <TouchableOpacity
            onPress={handleSkipAll}
            style={{ alignSelf: 'flex-end' }}
            accessibilityLabel="Skip profile setup (dev only)"
          >
            <Text className="opacity-50 text-xs">Skip setup</Text>
          </TouchableOpacity>
        )}
        {/* ── Step 0: Password ── */}
        {step === 0 && (
          <>
            <Text className="text-2xl font-bold">Secure your account</Text>
            <Text className="opacity-70 leading-6">
              Set a password so you can sign in with email next time.
            </Text>

            <View style={{ gap: 8 }}>
              <TextField
                leadingAccessory={<Lock size={20} color={Colors.$textPrimary} />}
                trailingAccessory={
                  <TouchableOpacity
                    onPress={() => setShowPassword((v) => !v)}
                    accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                    style={{ justifyContent: 'center', paddingHorizontal: 4 }}
                  >
                    {showPassword ? (
                      <EyeOff size={20} color={Colors.$textPrimary} />
                    ) : (
                      <Eye size={20} color={Colors.$textPrimary} />
                    )}
                  </TouchableOpacity>
                }
                placeholder="Password"
                value={password}
                onChangeText={(v) => {
                  setError(null)
                  setPasswordValue(v)
                }}
                onFocus={() => setPasswordFocused(true)}
                onBlur={() => setPasswordFocused(false)}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                floatingPlaceholder
                containerStyle={fieldStyle}
              />
              <PasswordStrengthGauge
                password={password}
                policy={DEFAULT_POLICY}
                focused={passwordFocused}
              />
            </View>

            <TextField
              leadingAccessory={<Lock size={20} color={Colors.$textPrimary} />}
              placeholder="Confirm password"
              value={confirmPassword}
              onChangeText={(v) => {
                setError(null)
                setConfirmPassword(v)
              }}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              floatingPlaceholder
              containerStyle={fieldStyle}
            />
          </>
        )}

        {/* ── Step 1: Identity ── */}
        {step === 1 && (
          <>
            <Text className="text-2xl font-bold">Your identity</Text>
            <Text className="opacity-70 leading-6">How should others know you on CardMania?</Text>

            <AvatarPicker fallbackName={displayName} />

            <TextField
              placeholder="Display name"
              value={displayName}
              onChangeText={(v) => {
                setError(null)
                setDisplayName(v)
              }}
              autoCapitalize="words"
              floatingPlaceholder
              containerStyle={fieldStyle}
            />

            <TextField
              placeholder="@handle"
              value={username ? `@${username}` : ''}
              onChangeText={(v) => {
                setError(null)
                setUsername(v.replace(/^@+/, '').toLowerCase())
              }}
              autoCapitalize="none"
              autoCorrect={false}
              floatingPlaceholder
              containerStyle={fieldStyle}
            />
          </>
        )}

        {/* ── Step 2: Bio ── */}
        {step === 2 && (
          <>
            <Text className="text-2xl font-bold">About you</Text>
            <Text className="opacity-70 leading-6">
              A short intro shown on your profile. Totally optional.
            </Text>

            <TextField
              placeholder="Bio"
              value={bio}
              onChangeText={setBio}
              multiline
              numberOfLines={4}
              floatingPlaceholder
              containerStyle={[fieldStyle, { minHeight: 100 }]}
            />
          </>
        )}

        {/* ── Step 3: Collector type ── */}
        {step === 3 && (
          <>
            <Text className="text-2xl font-bold">How you collect</Text>
            <Text className="opacity-70 leading-6">
              Select all that apply — you can change this any time.
            </Text>

            <View style={{ flexDirection: 'column', gap: 12 }}>
              <CollectorChip
                label="Hobbyist"
                description="You're building specific sets or collections. Nearby sellers and traders can find you when they have cards you're looking for. You have more control over how public your profile and location are."
                icon={
                  <Star
                    size={20}
                    color={isHobbyist ? Colors.$textDefault : Colors.rgba(Colors.$textDefault, 0.5)}
                  />
                }
                active={isHobbyist}
                onPress={() => setIsHobbyist((v) => !v)}
              />
              <CollectorChip
                label="Trader"
                description="You buy and sell actively for margins. Your storefront is discoverable at greater distances and your profile is more publicly visible, making it easier for hobbyists and other traders to find you."
                icon={
                  <TrendingUp
                    size={20}
                    color={isTrader ? Colors.$textDefault : Colors.rgba(Colors.$textDefault, 0.5)}
                  />
                }
                active={isTrader}
                onPress={() => setIsTrader((v) => !v)}
              />
            </View>
          </>
        )}

        {/* ── Step 4: Location ── */}
        {step === 4 && (
          <>
            <Text className="text-2xl font-bold">Your location</Text>
            <Text className="opacity-70 leading-6">
              Connects you with nearby collectors and sellers. Hobbyists get more privacy control;
              traders get broader reach. You can change this any time.
            </Text>

            <View
              style={{
                borderRadius: 14,
                borderWidth: 2,
                borderColor: Colors.rgba(Colors.$textDefault, 0.3),
                backgroundColor: Colors.rgba(Colors.$textDefault, 0.05),
                paddingHorizontal: 8,
              }}
            >
              <LocationPicker>
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 4 }}
                >
                  <MapPin size={20} color={Colors.rgba(Colors.$textDefault, 0.7)} />
                  <Text className="opacity-70">Location</Text>
                </View>
              </LocationPicker>
              <View
                style={{
                  borderTopWidth: 1,
                  borderColor: Colors.rgba(Colors.$textDefault, 0.15),
                  paddingHorizontal: 4,
                }}
              >
                <ShareLocationToggle />
              </View>
            </View>
          </>
        )}

        {/* ── Step 5: Shipping address ── */}
        {step === 5 && (
          <>
            <Text className="text-2xl font-bold">Shipping address</Text>
            <Text className="opacity-70 leading-6">
              {
                "We\'ll pre-fill this when you confirm a trade. You can update or change it at any time before shipping."
              }
            </Text>

            <AddressForm
              value={{ ...address, recipient_name: address.recipient_name || displayName }}
              onChange={setAddress}
              errors={addrErrors}
            />
          </>
        )}

        {/* ── Step 6: Payouts (traders only) ── */}
        {step === PAYOUTS_STEP && (
          <>
            <Text className="text-2xl font-bold">{PAYOUTS_STEP_TITLE}</Text>
            <Text className="opacity-70 leading-6">{PAYOUTS_STEP_INTRO}</Text>
            <PayoutsStepPoints />
          </>
        )}

        {/* Error */}
        {error ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              alignSelf: 'center',
              gap: 8,
              paddingVertical: 8,
              paddingHorizontal: 12,
              borderRadius: BorderRadiuses.br30,
              backgroundColor: Colors.rgba(Colors.$backgroundDangerHeavy, 0.15),
              borderWidth: 1,
              borderColor: Colors.rgba(Colors.$textDanger, 0.3),
            }}
          >
            <AlertCircle size={14} color={Colors.$textDanger} />
            <Text style={{ color: Colors.$textDanger, fontSize: 13, flexShrink: 1 }}>{error}</Text>
          </View>
        ) : null}

        {/* Navigation */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 8,
          }}
        >
          <StepDots current={step - firstStep} total={lastStep + 1 - firstStep} />

          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            {/* Skip link — not available on the password/identity steps (both required) */}
            {step > 1 && (
              <TouchableOpacity
                onPress={handleSkip}
                disabled={saving}
                accessibilityLabel={
                  step === PAYOUTS_STEP ? 'Set up payouts later' : 'Skip this step'
                }
              >
                <Text className="opacity-50 text-sm">
                  {step === PAYOUTS_STEP ? 'Later' : 'Skip'}
                </Text>
              </TouchableOpacity>
            )}

            {step > firstStep && (
              <Button variant="outline" onPress={handleBack} disabled={saving}>
                <Text>Back</Text>
              </Button>
            )}

            {step < lastStep ? (
              <Button onPress={handleNext}>
                <Text>Next</Text>
              </Button>
            ) : step === PAYOUTS_STEP ? (
              <Button onPress={() => handleFinish({ setUpPayouts: true })} disabled={saving}>
                <Text>{saving ? 'Opening Stripe…' : 'Set up payouts'}</Text>
              </Button>
            ) : (
              <Button onPress={() => handleFinish()} disabled={saving}>
                <Text>{saving ? 'Saving…' : 'Finish'}</Text>
              </Button>
            )}
          </View>
        </View>
      </MotiView>
    </GradientBackground>
  )
}
