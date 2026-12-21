# shadowbx.io landing page (ITS-238)

A static page in `public/landing/`, served at the root of **shadowbx.io** by the same Vercel build as the app.

## How it's served

- Expo copies `public/` into `dist/` as is, so the page has no build step: plain HTML, CSS and ES modules.
- The build renames the app shell from `dist/index.html` to `dist/app.html` (`buildCommand` in `vercel.json`). With no `index.html`, `/` falls through to the rewrites: on `shadowbx.io` and `www.shadowbx.io` it serves `/landing/index.html`, and everywhere else the catch-all serves `/app.html` as before.
- The `.io` redirect to `.app` skips `landing/` and `api/waitlist`, so the page's own files and its form keep working on `.io`.
- Fonts (Google Fonts, SIL Open Font License) and three.js 0.187.0 (MIT, `vendor/three-LICENSE.txt`) are copied into the folder, so the page loads nothing from other hosts. Both folders are cached for a year.
- The 3D slab loads after the text and the form. Without WebGL the card is drawn flat in its place. With reduced motion it doesn't turn or follow the pointer.

## Design

- Neo-Swiss on the app's own design system: a 12-column grid with its column lines in the hero, Montserrat titles with small uppercase Space Mono captions (as `HeaderTitle`), the `BRAND_PURPLE` tokens, the pill toggle, light by default and dark by system setting.
- Purple mesh gradients carry the slab, the value card and the closing band. They get a fine ordered-dither grain so they don't band, and dithered edges where they meet the page (`dither()` in `landing.js`). The dither sits under the 3D canvas, so the slab always draws over it.
- The cards are the app's placeholder art (`ShadowBxCardArt.tsx`), redrawn on canvas in `art.js`. The frosted value card, offer thread, listings and deal steps copy the app's own screens.
- References (Mobbin): OFF+BRAND (grid type over a gradient), Webflow ebooks (a card set on a soft gradient), Ragged Edge and Mixpanel (soft purple gradient bands), FREITAG and Maze (pixel and dither texture).

## Waitlist

- The forms POST `{ email, website }` to `/api/waitlist` on the same domain. `vercel.json` forwards that to the `waitlist` edge function, so the page carries no API key. `website` is a hidden field that only bots fill in.
- The function calls `public.join_waitlist()`, which stores the lowercased email in `public.waitlist_signups` with the consent wording shown beside the form (`CONSENT_TEXT` in `supabase/functions/waitlist/handler.ts`; a Jest test checks that the page shows the same words).
- The reply is the same whether or not the email was already on the list. New sign-ups are capped at 500 an hour across everyone (`429` past that).
- Nobody can read the table with a public or signed-in key. To read it, use the SQL editor: `select email, created_at from public.waitlist_signups where unsubscribed_at is null order by created_at;`
- Unsubscribes are manual for now: set `unsubscribed_at`. Joining again clears it.
- The table lives in the staging project, the only hosted one. Move it when a production project exists.

## Content rules

Every claim on the page has to be true of the shipped app, and every card, price and event on it is a labelled sample. Re-check the copy when features or the beta's shipping rules change.
