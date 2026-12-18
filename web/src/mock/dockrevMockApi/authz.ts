import type { SettingsResponse } from '../../api'
import type { DockrevMockAuthz } from './shared'

/**
 * The backend exempts exactly these reads from authorization
 * (`crates/dockrev-api/src/api/mod.rs`). The mock must match, otherwise a
 * blocked visitor sees a mock artefact instead of the product's 200 contract.
 */
function isPublicMockApiPath(urlPath: string, method: string): boolean {
  if (method === 'GET' && (urlPath === '/api/health' || urlPath === '/api/version')) return true
  if (method === 'GET' && urlPath === '/api/public/navigation') return true
  if (method === 'GET' && urlPath.startsWith('/api/homepage-icons/')) return true
  return urlPath.startsWith('/api/webhooks/')
}

const REASON_MESSAGE: Record<
  Exclude<DockrevMockAuthz, { state: 'allowed' }>['reason'],
  string
> = {
  identity_missing: 'identity is missing',
  authz_config_missing: 'authorization target is not configured',
  authz_not_administrator: 'identity is not an administrator',
}

/**
 * Builds the same rejection payload the Rust `authz_error` handler emits, so the
 * product's own block page takes over unchanged: `401 auth_required` when no
 * acceptable identity exists, and `403 forbidden` when the identity is known but
 * is not an administrator. Returns null when the request is allowed.
 */
export function mockAuthzRejection(
  authz: DockrevMockAuthz | undefined,
  urlPath: string,
  method: string,
  auth: SettingsResponse['auth'] | undefined,
): { status: 401 | 403; body: unknown } | null {
  if (authz?.state !== 'blocked' || isPublicMockApiPath(urlPath, method)) return null
  // A deployment that declares public mode never concludes an authorization failure.
  if (auth?.scheme === 'public') return null
  const forbidden = authz.reason === 'authz_not_administrator'
  return {
    status: forbidden ? 403 : 401,
    body: {
      error: {
        code: forbidden ? 'forbidden' : 'auth_required',
        message: forbidden ? 'forbidden' : 'auth required',
        details: {
          scheme: auth?.scheme ?? 'forward',
          reason: authz.reason,
          message: REASON_MESSAGE[authz.reason],
          loginUrl: auth?.loginUrl ?? null,
          logoutUrl: auth?.logoutUrl ?? null,
          forwardHeaderName: auth?.forwardHeaderName ?? 'X-Forwarded-User',
          groupHeaderName: auth?.groupHeaderName ?? 'Remote-Groups',
          allowedUserMasked: auth?.allowedUserMasked ?? null,
          allowedGroupMasked: auth?.allowedGroupMasked ?? null,
          currentUser: auth?.currentUser ?? null,
          currentGroups: auth?.currentGroups ?? [],
          avatarUrl: null,
          authorizationMode: auth?.authorizationMode ?? 'user_or_group',
          identityProviderIssuer: auth?.identityProviderIssuer ?? null,
        },
      },
    },
  }
}
