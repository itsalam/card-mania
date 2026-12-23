/**
 * Shared helper for the admin-sentry edge function (ITS-213), called through the
 * card-mania-staging resource like every other admin call: the signed-in admin's own access
 * token goes in Authorization, and the function checks admin.has_role('ops') with it before
 * asking Sentry with its own read-only token. Retool never holds a Sentry token.
 *
 * Returns the same result shape as callRpc, so the pages and AuthContext.callAdmin treat it
 * like an RPC. An expired session (the functions gateway answers 401) is reported with
 * PostgREST's expiry code so callAdmin refreshes the token and retries once.
 */
import type { RpcResult } from './rpc'
import { errorMessage } from './rpc'

export async function callAdminSentry<T = unknown>(
  accessToken: string,
  body: Record<string, unknown>,
): Promise<RpcResult<T>> {
  try {
    const res = await cardManiaStaging.rawRequest<unknown>({
      path: '/functions/v1/admin-sentry',
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      bodyType: 'json',
      body,
    })
    const data = res.data
    if (data !== null && typeof data === 'object' && !Array.isArray(data)) {
      const obj = data as Record<string, unknown>
      // The function's own errors: { error: "..." }.
      if (typeof obj['error'] === 'string') return { ok: false, message: obj['error'] }
      // The gateway's JWT check: { code: 401, message: "Invalid JWT" } (or msg).
      const gatewayMessage = typeof obj['message'] === 'string' ? obj['message'] : typeof obj['msg'] === 'string' ? obj['msg'] : null
      if (gatewayMessage !== null && (obj['code'] === 401 || obj['code'] === '401' || /jwt/i.test(gatewayMessage))) {
        return { ok: false, code: 'PGRST303', message: gatewayMessage }
      }
    }
    return { ok: true, data: data as T }
  } catch (err) {
    const message = errorMessage(err)
    return /jwt|\b401\b/i.test(message) ? { ok: false, code: 'PGRST303', message } : { ok: false, message }
  }
}
