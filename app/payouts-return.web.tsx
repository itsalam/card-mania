// Stripe's return/refresh page for onboarding started in the app (ITS-149; see
// supabase/functions/stripe-connect/urls.ts). It opens inside the app's in-app browser, which
// isn't signed in to the website, so it's public (not under /settings). It redirects to the
// app's payouts URL; the browser session sees that and closes, and the app re-reads the status.
import { APP_PAYOUTS_RETURN_URL } from '@/client/payments/payouts'
import { Text } from '@/components/ui/text/base-text'
import { useLocalSearchParams } from 'expo-router'
import { useEffect } from 'react'
import { Pressable, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

export default function PayoutsReturnPage() {
  const { status } = useLocalSearchParams<{ status?: string }>()
  const target = `${APP_PAYOUTS_RETURN_URL}?status=${status === 'refresh' ? 'refresh' : 'return'}`

  useEffect(() => {
    window.location.replace(target)
  }, [target])

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        padding: 32,
        backgroundColor: Colors.$backgroundDefault,
      }}
    >
      <Text style={{ fontSize: 20, fontFamily: 'Montserrat_600SemiBold' }}>
        Taking you back to the app…
      </Text>
      <Text style={{ color: Colors.$textNeutral, textAlign: 'center', maxWidth: 360 }}>
        Your payout details are saved with Stripe. If the app doesn’t open, close this page.
      </Text>
      <Pressable
        accessibilityRole="link"
        onPress={() => window.location.replace(target)}
        style={{
          paddingHorizontal: 20,
          paddingVertical: 10,
          borderRadius: 8,
          backgroundColor: Colors.$backgroundPrimaryHeavy,
        }}
      >
        <Text style={{ color: Colors.$textOnFill, fontWeight: '600' }}>Open the app</Text>
      </Pressable>
    </View>
  )
}
