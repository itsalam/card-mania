# shadowbx.io landing page (ITS-238)

A static page in `public/landing/`, served at the root of **shadowbx.io** by the same Vercel build as the app.

## How it's served

- Expo copies `public/` into `dist/` as is, so the page has no build step: plain HTML, CSS and ES modules.
- The build renames the app shell from `dist/index.html` to `dist/app.html` (`buildCommand` in `vercel.json`). With no `index.html`, `/` falls through to the rewrites: on `shadowbx.io` and `www.shadowbx.io` it serves `/landing/index.html`, and everywhere else the catch-all serves `/app.html` as before.
- The `.io` redirect to `.app` skips `landing/` and `api/waitlist`, so the page's own files and its form keep working on `.io`.
- Fonts (Google Fonts, SIL Open Font License) and three.js 0.187.0 (MIT, `vendor/three-LICENSE.txt`) are copied into the folder, so the page loads nothing from other hosts. Both folders are cached for a year.
- The hero's slab conveyor loads after the text and the form. Without WebGL one card is drawn flat in the free space and the pause button is hidden. With reduced motion the cards hold still and the button reads Play. It also stops drawing while the hero is off screen.

## Design

- Neo-Swiss on the app's own design system: Montserrat titles with small uppercase Space Mono captions (as `HeaderTitle`), the `BRAND_PURPLE` tokens, the pill toggle, light by default and dark by system setting.
- **Hero:** the app's shoulder cut-out (`components/Background.tsx`, `features/home/TickerTape.tsx`) as the page's container. `shoulder.js` clips a rounded box with notches in three corners, each holding pills: the menu and the logo top right, "Open the app" and the waitlist bottom right, and the animation's pause bottom left. The cut-out's inner corners are rounded to the pills' radius.
- **Slab conveyor** (`carousel.js`): six sample slabs ride a curve that keeps clear of the text, one step every 10 seconds. The card at the focus point (the middle of the free space beside the text, or mid-band on phones) is close and square-on. Its neighbours stay nearly square, and the far ends fall back and lean at random angles. A screen pass adds a lens vignette around the focus and a glass flare where cards enter and leave.
- **Halftone:** round-dot Ben-Day dots (a 13px screen at 15°) on background gradients only, never on a card's container. A clear lane along the conveyor's path keeps every dot out from behind a card, because the slabs are clear plastic. Light uses purple dots; dark uses ink dots, darker than the glow, so the silver slabs stay the lightest thing on screen. The closing band's top edge dissolves into the page in dots (`halftone()` in `landing.js`).
- **Sports silver** (`BRAND_SILVER`, `$outlineSilver` / `$highlightSilver`): keylines and pill outlines in light. In dark it is a highlight only: the double keyline over each list, the timeline and its markers, and the logo pill's rim. Never text.
- The cards are the app's placeholder art (`ShadowBxCardArt.tsx`), redrawn on canvas in `art.js`. The frosted value card, listings and deal steps copy the app's own screens.
- **Into the app:** "Open the app" (hero) and "Look around shadowbx.app" (Shop section) go to shadowbx.app. There, anyone can search cards and find sellers' public shops (`/<username>`) without an account, because web visitors get an anonymous session (`app/_providers.web.tsx`). Offers, cart, checkout, transactions and settings need a real account (`lib/auth/protectedRoutes.ts`). shadowbx.app runs on the staging Supabase project for now, so it shows staging's sellers.
- References: Mobbin: OFF+BRAND (grid type over a gradient), Webflow ebooks (a card set on a soft gradient), Ragged Edge and Mixpanel (soft purple gradient bands), FREITAG and Maze (pixel and dot texture). Also horizonx's glass exit carousel (a stepping diagonal conveyor that leaves in a glass flare) and Rivr's landing on motionsites (a container with shoulder cut-outs for its links); Refero wasn't available (no subscription).

## Waitlist

- The forms POST `{ email, website }` to `/api/waitlist` on the same domain. `vercel.json` forwards that to the `waitlist` edge function, so the page carries no API key. `website` is a hidden field that only bots fill in.
- The function calls `public.join_waitlist()`, which stores the lowercased email in `public.waitlist_signups` with the consent wording shown beside the form (`CONSENT_TEXT` in `supabase/functions/waitlist/handler.ts`; a Jest test checks that the page shows the same words).
- The reply is the same whether or not the email was already on the list. New sign-ups are capped at 500 an hour across everyone (`429` past that).
- Nobody can read the table with a public or signed-in key. To read it, use the SQL editor: `select email, created_at from public.waitlist_signups where unsubscribed_at is null order by created_at;`
- Unsubscribes are manual for now: set `unsubscribed_at`. Joining again clears it.
- The table lives in the staging project, the only hosted one. Move it when a production project exists.

## Content rules

Every claim on the page has to be true of the shipped app, and every card, price and event on it is a labelled sample. Re-check the copy when features or the beta's shipping rules change.
