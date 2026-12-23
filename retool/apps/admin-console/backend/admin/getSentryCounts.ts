import { callAdminSentry } from './adminSentry'

type Params = { accessToken: string; days?: number }

/** Unresolved Sentry issues for the tiles: admin-sentry `counts` → { days, unresolved, new_last_24h, by_project }. */
export default async function (req: { params: Params }) {
  const { accessToken, days } = req.params
  return callAdminSentry(accessToken, { action: 'counts', days: days ?? 14 })
}
