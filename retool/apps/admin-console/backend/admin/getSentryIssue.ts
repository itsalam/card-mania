import { callAdminSentry } from './adminSentry'

type Params = { accessToken: string; issueId: string }

/** One Sentry issue and its latest event: admin-sentry `issue` → { issue, latest_event }. */
export default async function (req: { params: Params }) {
  const { accessToken, issueId } = req.params
  return callAdminSentry(accessToken, { action: 'issue', issue_id: issueId })
}
