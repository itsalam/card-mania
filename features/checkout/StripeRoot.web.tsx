// Web: nothing to provide; PayButton.web.tsx sets up Stripe.js itself.
import { ReactNode } from 'react'

export function StripeRoot({ children }: { children: ReactNode }) {
  return <>{children}</>
}
