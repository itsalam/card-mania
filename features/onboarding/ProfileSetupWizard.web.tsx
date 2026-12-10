import {
  AddressDraft,
  DraftErrors,
  emptyDraft,
  useSaveAddress,
  validateDraft,
} from '@/client/addresses'
import { startPayoutOnboarding } from '@/client/payments/payouts'
import { TextField } from '@/components/ui/input/base-input'
import { Spinner } from '@/components/ui/spinner'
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
import { Eye, EyeOff, Lock, MapPin, Star, TrendingUp } from 'lucide-react-native'
import { useRef, useState } from 'react'
import { Pressable, TouchableOpacity, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

// Steps 0–5 for everyone; traders also get step 6, setting up payouts (ITS-149).
const ADDRESS_STEP = 5
const PAYOUTS_STEP = 6

// ── Step dots ─────────────────────────────────────────────────────────────────

function StepDots({ current, total }: { current: number; total: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {Array.from({ length: total }).map((_, i) => (
        <View
          key={i}
          style={
            {
              width: i === current ? 20 : 8,
              height: 8,
              borderRadius: 4,
              backgroundColor:
                i === current
                  ? Colors.$backgroundPrimaryHeavy
                  : Colors.rgba(Colors.$outlineNeutral, 0.4),
              transition: 'width 0.2s ease, background-color 0.2s ease',
            } as any
          }
        />
      ))}
    </View>
  )
}

// ── Collector chip ─────────────────────────────────────────────────────────────

function CollectorChip({
  label,
  description,
  icon,
  active,
  onPress,
}: {
  label: string
  description: string
  icon: React.ReactNode
  active: boolean
  onPress: () => void
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={
        {
          gap: 8,
          paddingVertical: 14,
          paddingHorizontal: 16,
          borderRadius: 12,
          borderWidth: 2,
          borderColor: active
            ? Colors.$backgroundPrimaryHeavy
            : Colors.rgba(Colors.$outlineNeutral, 0.35),
          backgroundColor: active
            ? Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.1)
            : Colors.rgba(Colors.$backgroundElevated, 0.4),
          transition: 'border-color 0.15s, background-color 0.15s',
        } as any
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {icon}
        <Text style={{ fontSize: 15, fontWeight: '600', color: Colors.$textDefault }}>{label}</Text>
      </View>
      <Text style={{ fontSize: 13, lineHeight: 18, color: Colors.$textNeutral }}>
        {description}
      </Text>
    </TouchableOpacity>
  )
}

// ── Wizard ────────────────────────────────────────────────────────────────────

export function ProfileSetupWizard() {
  const { profile, updateProfile, setProfileSetupComplete, setPassword, user } = useUserStore()
  const isPhoneUser = user?.app_metadata?.provider === 'phone'

  const startStep = isPhoneUser ? 0 : 1
  const [step, setStep] = useState(startStep)
  const [fading, setFading] = useState(false)
  const direction = useRef<1 | -1>(1)

  // Step 0
  const [password, setPasswordValue] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [passwordFocused, setPasswordFocused] = useState(false)

  // Steps 1–5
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
  // Set once the profile and address are saved, so a retry doesn't save twice.
  const saved = useRef(false)

  const lastStep = isTrader ? PAYOUTS_STEP : ADDRESS_STEP

  const startTour = () => setTimeout(() => useOnboardingStore.getState().start(), 900)

  const navigateTo = (next: number) => {
    setFading(true)
    setTimeout(() => {
      setStep(next)
      setFading(false)
    }, 180)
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
        setError(err?.message ?? 'Failed to set password.')
        setSaving(false)
        return
      }
      setSaving(false)
    }
    if (step === 1) {
      if (!displayName.trim()) return setError('Please enter a display name.')
      if (!username.trim()) return setError('Please enter a handle.')
      if (!/^[a-z0-9_]+$/.test(username.trim()))
        return setError('Handle may only contain lowercase letters, numbers, and underscores.')
    }
    if (step === ADDRESS_STEP && !checkAddress()) return
    setError(null)
    direction.current = 1
    navigateTo(step + 1)
  }

  const handleBack = () => {
    setError(null)
    direction.current = -1
    navigateTo(Math.max(step - 1, startStep))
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
      setError(err?.message ?? 'Failed to save profile.')
      setSaving(false)
      return
    }
    if (!setUpPayouts) {
      await setProfileSetupComplete(true)
      return startTour()
    }
    // Stripe takes over the page and returns to /settings/payouts?status=return, so setup is
    // marked complete once the link exists, just before leaving. If the link can't be made,
    // the wizard is still here to say so.
    try {
      await startPayoutOnboarding({ beforeOpen: () => setProfileSetupComplete(true) })
    } catch (error) {
      reportError({ context: 'ProfileSetup.payouts', error })
      setError('Couldn’t open Stripe. Try again, or set up payouts later in Settings.')
      setSaving(false)
    }
  }

  // Skipping the address step clears whatever was typed there.
  const handleSkip = () => {
    if (step === ADDRESS_STEP) {
      setAddress(emptyDraft())
      setAddrErrors({})
    }
    if (step === lastStep) {
      handleFinish({ skipAddress: step === ADDRESS_STEP })
    } else {
      setError(null)
      navigateTo(step + 1)
    }
  }

  const fieldStyle = {
    backgroundColor: Colors.rgba(Colors.$backgroundElevated, 0.5),
  }

  return (
    // Full-screen backdrop
    <View
      style={
        {
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 1000,
          backgroundColor: Colors.rgba(Colors.$backgroundDefault, 0.65),
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
        } as any
      }
    >
      {/* Card */}
      <View
        style={
          {
            width: '100%',
            maxWidth: 520,
            backgroundColor: Colors.$backgroundDefault,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: Colors.rgba(Colors.$outlineNeutral, 0.2),
            padding: 32,
            gap: 20,
            boxShadow: '0 24px 64px rgba(0,0,0,0.4)',
            overflow: 'hidden',
          } as any
        }
      >
        {/* Step content — fades between steps */}
        <View
          style={
            {
              gap: 16,
              opacity: fading ? 0 : 1,
              transform: [{ translateX: fading ? direction.current * 16 : 0 }],
              transition: 'opacity 0.18s ease, transform 0.18s ease',
            } as any
          }
        >
          {/* ── Step 0: Password ── */}
          {step === 0 && (
            <>
              <Text style={{ fontSize: 22, fontWeight: '700', color: Colors.$textDefault }}>
                Secure your account
              </Text>
              <Text style={{ color: Colors.$textNeutral, lineHeight: 22 }}>
                Set a password so you can sign in with email next time.
              </Text>
              <View style={{ gap: 8 }}>
                <TextField
                  leadingAccessory={<Lock size={18} color={Colors.$textPrimary} />}
                  trailingAccessory={
                    <TouchableOpacity
                      onPress={() => setShowPassword((v) => !v)}
                      style={{ justifyContent: 'center', paddingHorizontal: 4 }}
                    >
                      {showPassword ? (
                        <EyeOff size={18} color={Colors.$textPrimary} />
                      ) : (
                        <Eye size={18} color={Colors.$textPrimary} />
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
                leadingAccessory={<Lock size={18} color={Colors.$textPrimary} />}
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
              <Text style={{ fontSize: 22, fontWeight: '700', color: Colors.$textDefault }}>
                Your identity
              </Text>
              <Text style={{ color: Colors.$textNeutral, lineHeight: 22 }}>
                How should others know you on Card Mania?
              </Text>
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
              <Text style={{ fontSize: 22, fontWeight: '700', color: Colors.$textDefault }}>
                About you
              </Text>
              <Text style={{ color: Colors.$textNeutral, lineHeight: 22 }}>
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
              <Text style={{ fontSize: 22, fontWeight: '700', color: Colors.$textDefault }}>
                How you collect
              </Text>
              <Text style={{ color: Colors.$textNeutral, lineHeight: 22 }}>
                Select all that apply — you can change this any time.
              </Text>
              <View style={{ gap: 10 }}>
                <CollectorChip
                  label="Hobbyist"
                  description="Building specific sets or collections. Nearby sellers can find you when they have cards you want."
                  icon={
                    <Star
                      size={18}
                      color={isHobbyist ? Colors.$backgroundPrimaryHeavy : Colors.$iconNeutral}
                    />
                  }
                  active={isHobbyist}
                  onPress={() => setIsHobbyist((v) => !v)}
                />
                <CollectorChip
                  label="Trader"
                  description="Buy and sell actively for margins. Your storefront is more publicly visible to hobbyists and other traders."
                  icon={
                    <TrendingUp
                      size={18}
                      color={isTrader ? Colors.$backgroundPrimaryHeavy : Colors.$iconNeutral}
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
              <Text style={{ fontSize: 22, fontWeight: '700', color: Colors.$textDefault }}>
                Your location
              </Text>
              <Text style={{ color: Colors.$textNeutral, lineHeight: 22 }}>
                Connects you with nearby collectors and sellers. You can update this any time in
                Settings.
              </Text>
              <View
                style={{
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: Colors.rgba(Colors.$outlineNeutral, 0.3),
                  backgroundColor: Colors.rgba(Colors.$backgroundElevated, 0.4),
                  paddingHorizontal: 8,
                }}
              >
                <LocationPicker>
                  <View
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 4 }}
                  >
                    <MapPin size={16} color={Colors.$iconNeutral} />
                    <Text style={{ color: Colors.$textNeutral }}>Location</Text>
                  </View>
                </LocationPicker>
                <View
                  style={{
                    borderTopWidth: 1,
                    borderColor: Colors.rgba(Colors.$outlineNeutral, 0.3),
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
              <Text style={{ fontSize: 22, fontWeight: '700', color: Colors.$textDefault }}>
                Shipping address
              </Text>
              <Text style={{ color: Colors.$textNeutral, lineHeight: 22 }}>
                Pre-filled when you confirm a trade. You can update this before shipping.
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
              <Text style={{ fontSize: 22, fontWeight: '700', color: Colors.$textDefault }}>
                {PAYOUTS_STEP_TITLE}
              </Text>
              <Text style={{ color: Colors.$textNeutral, lineHeight: 22 }}>
                {PAYOUTS_STEP_INTRO}
              </Text>
              <PayoutsStepPoints />
            </>
          )}

          {/* Error */}
          {error ? (
            <Text style={{ color: Colors.$textDanger, fontSize: 13, textAlign: 'center' }}>
              {error}
            </Text>
          ) : null}
        </View>

        {/* Navigation footer */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 4,
          }}
        >
          <StepDots current={step} total={lastStep + 1} />

          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            {step > startStep + 1 && (
              <Pressable onPress={handleSkip} disabled={saving}>
                <Text style={{ fontSize: 13, color: Colors.$textNeutral }}>
                  {step === PAYOUTS_STEP ? 'Later' : 'Skip'}
                </Text>
              </Pressable>
            )}
            {step > startStep && (
              <Pressable
                onPress={handleBack}
                disabled={saving}
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 9,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: Colors.rgba(Colors.$outlineNeutral, 0.5),
                }}
              >
                <Text style={{ fontSize: 14, color: Colors.$textDefault }}>Back</Text>
              </Pressable>
            )}
            <Pressable
              onPress={
                step < lastStep
                  ? handleNext
                  : () => handleFinish({ setUpPayouts: step === PAYOUTS_STEP })
              }
              disabled={saving}
              style={{
                paddingHorizontal: 20,
                paddingVertical: 9,
                borderRadius: 8,
                backgroundColor: Colors.$backgroundPrimaryHeavy,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
              }}
            >
              {saving && <Spinner style={{ width: 14, height: 14 }} />}
              <Text style={{ fontSize: 14, fontWeight: '600', color: Colors.$textOnFill }}>
                {saving
                  ? step === PAYOUTS_STEP
                    ? 'Opening Stripe…'
                    : 'Saving…'
                  : step < lastStep
                    ? 'Next'
                    : step === PAYOUTS_STEP
                      ? 'Set up payouts'
                      : 'Finish'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  )
}
