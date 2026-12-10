// Where Stripe sends a seller after hosted onboarding (return) or when the link has expired
// (refresh). On the web, that's the Payouts page. The app (client: 'app') gets the public
// /payouts-return page instead: the app's in-app browser isn't signed in to the website, and
// that page redirects to cardmania://settings/payouts, which closes the browser session and
// brings the seller back to the app (ITS-149).
export function onboardingUrls(webBase: string, client?: string) {
  const page = client === 'app' ? 'payouts-return' : 'settings/payouts'
  return {
    return_url: `${webBase}/${page}?status=return`,
    refresh_url: `${webBase}/${page}?status=refresh`,
  }
}
