// Optional "Get paid" step at the end of profile setup, shown to sellers who picked Trader
// (ITS-149, founder decision Dec 8, 2026: payout verification is optional at sign-up and stays
// reachable from Settings → Payouts). The wizards render the title and the buttons.
//
// Design refs (Mobbin):
// - Turo, "Set up Stripe account" onboarding step: what Stripe will ask for, then Continue:
//   https://mobbin.com/screens/750e530b-6c89-4fe3-bc55-03790bf69f2e
// - DoorDash Dasher, earnings setup with "Choose later" under the primary action:
//   https://mobbin.com/screens/4979a9c8-5d31-4765-bff9-e914ccc11ba9
// - Luma, "Start Selling Tickets": a short pitch and a single Stripe action:
//   https://mobbin.com/screens/e544b3ed-1306-4daf-948e-a29d5f9e8497
import { Text } from '@/components/ui/text/base-text'
import { Banknote, Clock, LucideIcon, ShieldCheck } from 'lucide-react-native'
import { View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

const POINTS: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: ShieldCheck,
    title: 'Verify your identity',
    body: 'Stripe, our payment provider, asks for your name, date of birth and address.',
  },
  {
    icon: Banknote,
    title: 'Add a bank account',
    body: 'Money from each sale goes there once the buyer confirms delivery.',
  },
  {
    icon: Clock,
    title: 'Takes about 5 minutes',
    body: 'Stop any time and finish later in Settings → Payouts.',
  },
]

export const PAYOUTS_STEP_TITLE = 'Get paid for your sales'
export const PAYOUTS_STEP_INTRO =
  'Set up payouts now or later. You can list cards without it, but you need it before your first sale.'

export function PayoutsStepPoints() {
  return (
    <View style={{ gap: 14 }}>
      {POINTS.map(({ icon: Icon, title, body }) => (
        <View key={title} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.15),
            }}
          >
            <Icon size={18} color={Colors.$iconPrimary} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: 15, fontWeight: '600' }}>{title}</Text>
            <Text style={{ fontSize: 13, lineHeight: 18, color: Colors.$textNeutral }}>{body}</Text>
          </View>
        </View>
      ))}
    </View>
  )
}
