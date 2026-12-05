import { HeaderTitle } from '@/components/ui/header-title'
// Seller payouts (ITS-149): set up and check Stripe payout onboarding.
//
// Design refs (Mobbin):
// - Rover, "connected to Stripe" status with an update button and "Powered by Stripe":
//   https://mobbin.com/screens/1c8a75b5-2f0a-43fa-b321-6dcb9c9f75ca
// - StubHub, "Action required: add payout method" banner above payout options:
//   https://mobbin.com/screens/de72cc4d-f4e7-4c37-a47d-d87819e1241f
// - Posh, per-capability status rows (Transfers / Sales enabled or disabled):
//   https://mobbin.com/screens/2571b039-d37a-4748-b709-52f6ac33dbed
import {
  PayoutStatus,
  useOpenPayoutDashboard,
  usePayoutStatus,
  useStartPayoutOnboarding,
} from '@/client/payments/payouts'
import { Text } from '@/components/ui/text/base-text'
import { reportError } from '@/lib/utils/report-error'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import {
  AlertTriangle,
  BadgeCheck,
  Banknote,
  ChevronLeft,
  CircleCheck,
  CircleDashed,
  Clock,
  LucideIcon,
  ShieldCheck,
  Wallet,
} from 'lucide-react-native'
import { ReactNode, useCallback, useEffect, useRef } from 'react'
import { ActivityIndicator, ScrollView, TouchableOpacity, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Colors } from 'react-native-ui-lib'

const COPY: Record<
  PayoutStatus['status'],
  { icon: LucideIcon; title: string; body: string; action: string }
> = {
  not_started: {
    icon: Wallet,
    title: 'Set up payouts to sell',
    body: 'Before your first sale, add your details and a bank account so we can pay you. Listing cards doesn’t need this.',
    action: 'Set up payouts',
  },
  incomplete: {
    icon: AlertTriangle,
    title: 'Finish setting up payouts',
    body: 'Stripe still needs a few details before you can accept offers or sell.',
    action: 'Continue setup',
  },
  restricted: {
    icon: AlertTriangle,
    title: 'Payouts are paused',
    body: 'Stripe has paused payouts on your account. Review your details to resolve it.',
    action: 'Review details',
  },
  ready: {
    icon: BadgeCheck,
    title: 'Payouts are ready',
    body: 'You can accept offers and sell. Money from each sale is sent to your bank once the buyer confirms delivery.',
    action: 'View payouts in Stripe',
  },
}

export function PayoutSettingsPage() {
  const router = useRouter()
  const { status: returnStatus } = useLocalSearchParams<{ status?: 'return' | 'refresh' }>()
  const { data, isLoading, refetch, isRefetching } = usePayoutStatus()
  const onboard = useStartPayoutOnboarding()
  const dashboard = useOpenPayoutDashboard()

  // Coming back from Stripe (web redirect) or to the screen (native browser closed).
  useFocusEffect(
    useCallback(() => {
      refetch()
    }, [refetch])
  )

  // Stripe sends an expired/used link to ?status=refresh: start a fresh one once.
  const refreshed = useRef(false)
  useEffect(() => {
    if (returnStatus === 'refresh' && !refreshed.current) {
      refreshed.current = true
      onboard.mutate(undefined, {
        onError: (error) => reportError({ context: 'Payouts.refreshLink', error }),
      })
    }
  }, [returnStatus, onboard])

  const state = data?.status ?? 'not_started'
  const copy = COPY[state]
  const busy = onboard.isPending || dashboard.isPending

  const onPrimary = () => {
    if (state === 'ready') {
      dashboard.mutate(undefined, {
        onError: (error) => reportError({ context: 'Payouts.dashboard', error }),
      })
    } else {
      onboard.mutate(undefined, {
        onError: (error) => reportError({ context: 'Payouts.onboard', error }),
      })
    }
  }

  const failed = onboard.isError || dashboard.isError

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.$backgroundDefault }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingHorizontal: 16,
          paddingVertical: 12,
        }}
      >
        <TouchableOpacity
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/settings'))}
          style={{ padding: 4 }}
          accessibilityLabel="Back"
        >
          <ChevronLeft size={24} color={Colors.$iconDefault} />
        </TouchableOpacity>
        <HeaderTitle style={{ flex: 1 }} caption="Settings" title="Payouts" />
        {/* Same width as the back button, so the title sits in the true centre. */}
        <View style={{ width: 32, alignItems: 'center' }}>
          {isRefetching && <ActivityIndicator size="small" />}
        </View>
      </View>

      {isLoading ? (
        <ActivityIndicator style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 24 }}>
          <StatusCard
            icon={copy.icon}
            title={copy.title}
            body={copy.body}
            emphasis={state === 'incomplete' || state === 'restricted'}
          >
            <TouchableOpacity
              onPress={onPrimary}
              disabled={busy}
              accessibilityRole="button"
              style={{
                alignSelf: 'flex-start',
                marginTop: 8,
                paddingHorizontal: 16,
                paddingVertical: 9,
                borderRadius: 999,
                opacity: busy ? 0.6 : 1,
                backgroundColor:
                  state === 'ready'
                    ? Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.35)
                    : Colors.$backgroundPrimaryHeavy,
              }}
            >
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: '600',
                  color: state === 'ready' ? Colors.$textDefault : Colors.$textDefaultLight,
                }}
              >
                {busy ? 'Opening Stripe…' : copy.action}
              </Text>
            </TouchableOpacity>
            {failed && (
              <Text style={{ fontSize: 13, color: Colors.$textDanger, marginTop: 6 }}>
                Couldn’t open Stripe. Check your connection and try again.
              </Text>
            )}
          </StatusCard>

          {state !== 'not_started' && (
            <Section label="Status">
              <StatusRow label="Identity and terms" done={Boolean(data?.details_submitted)} />
              <StatusRow label="Receive money from sales" done={Boolean(data?.transfers_active)} />
              <StatusRow label="Payouts to your bank" done={Boolean(data?.payouts_active)} />
              {Boolean(data?.requirements_due?.length) && (
                <Text style={{ fontSize: 13, color: Colors.$textNeutral }}>
                  {data!.requirements_due!.length === 1
                    ? '1 detail still needed.'
                    : `${data!.requirements_due!.length} details still needed.`}
                </Text>
              )}
            </Section>
          )}

          <Section label="How payouts work">
            <InfoRow
              icon={ShieldCheck}
              title="Stripe verifies your identity"
              body="Stripe, our payments partner, collects your ID and bank details. Card Mania never sees your bank account number."
            />
            <InfoRow
              icon={Clock}
              title="Paid after delivery"
              body="When a buyer pays, the money is held until they confirm the card arrived, then sent to your bank."
            />
            <InfoRow
              icon={Banknote}
              title="Fees"
              body="Card Mania’s fee is taken from each sale before it’s paid out."
            />
          </Section>

          <Text style={{ fontSize: 12, color: Colors.$textNeutralLight, textAlign: 'center' }}>
            Payments powered by Stripe
          </Text>
        </ScrollView>
      )}
    </SafeAreaView>
  )
}

function StatusCard({
  icon: Icon,
  title,
  body,
  emphasis,
  children,
}: {
  icon: LucideIcon
  title: string
  body: string
  emphasis?: boolean
  children?: ReactNode
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 12,
        padding: 16,
        borderRadius: 16,
        backgroundColor: Colors.$backgroundElevated,
        borderWidth: 1,
        borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
        borderLeftWidth: emphasis ? 4 : 1,
        borderLeftColor: emphasis
          ? Colors.$outlineWarning
          : Colors.rgba(Colors.$outlineNeutral, 0.4),
      }}
    >
      <Icon
        size={22}
        color={emphasis ? Colors.$outlineWarning : Colors.$iconPrimary}
        style={{ marginTop: 2 }}
      />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={{ fontSize: 16, fontWeight: '600' }}>{title}</Text>
        <Text style={{ fontSize: 14, color: Colors.$textNeutral, lineHeight: 20 }}>{body}</Text>
        {children}
      </View>
    </View>
  )
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ fontSize: 13, color: Colors.$textNeutralLight }}>{label.toUpperCase()}</Text>
      <View style={{ gap: 12 }}>{children}</View>
    </View>
  )
}

function StatusRow({ label, done }: { label: string; done: boolean }) {
  const Icon = done ? CircleCheck : CircleDashed
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Icon size={18} color={done ? Colors.$iconSuccess : Colors.$iconNeutral} />
      <Text style={{ flex: 1, fontSize: 14 }}>{label}</Text>
      <Text style={{ fontSize: 13, color: done ? Colors.$textSuccess : Colors.$textNeutral }}>
        {done ? 'Done' : 'Needed'}
      </Text>
    </View>
  )
}

function InfoRow({ icon: Icon, title, body }: { icon: LucideIcon; title: string; body: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <Icon size={18} color={Colors.$iconNeutral} style={{ marginTop: 2 }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 14, fontWeight: '600' }}>{title}</Text>
        <Text style={{ fontSize: 13, color: Colors.$textNeutral, lineHeight: 18 }}>{body}</Text>
      </View>
    </View>
  )
}

export default PayoutSettingsPage
