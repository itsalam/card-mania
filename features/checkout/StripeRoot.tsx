// Native: Stripe's provider for the Payment Sheet (ITS-148). The web build gets
// StripeRoot.web.tsx, since @stripe/stripe-react-native can't be bundled for web.
import { StripeProvider } from '@stripe/stripe-react-native'
import { ReactNode } from 'react'
import { STRIPE_PUBLISHABLE_KEY } from './config'

export function StripeRoot({ children }: { children: ReactNode }) {
  return (
    <StripeProvider publishableKey={STRIPE_PUBLISHABLE_KEY} urlScheme="cardmania">
      <>{children}</>
    </StripeProvider>
  )
}
