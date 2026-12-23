import { callAdminSentry } from './adminSentry'

type Params = { accessToken: string; userId: string; days?: number; limit?: number }

/** A user's recent Sentry issues: admin-sentry `user_issues` → { issues, total }. */
export default async function (req: { params: Params }) {
  const { accessToken, userId, days, limit } = req.params
  return callAdminSentry(accessToken, { action: 'user_issues', user_id: userId, days: days ?? 14, limit: limit ?? 25 })
}
