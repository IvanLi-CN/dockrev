import type { AuthScheme } from './api/types'
import { API_BASE } from './apiBase'

/**
 * The global auth boundary: the two conclusions that block every feature, the
 * details they carry, and the browser plumbing that reacts to them. The fetch
 * wrapper in `api.ts` reports through here; `App.tsx` listens.
 */

export type AuthRequiredDetails = {
  reason?: string
  message?: string
  scheme?: AuthScheme
  loginUrl?: string | null
  logoutUrl?: string | null
  identityProviderIssuer?: string | null
  forwardHeaderName?: string
  groupHeaderName?: string
  authorizationMode?: string
  allowedUserMasked?: string | null
  allowedGroupMasked?: string | null
  currentUser?: string | null
  currentGroups?: string[]
  avatarUrl?: string | null
}

/** Everything a global auth block needs: the HTTP conclusion plus its details. */
export type AuthFailure = {
  status: number
  code: string
  message?: string
  details: AuthRequiredDetails | null
}

export const AUTH_REQUIRED_EVENT = 'dockrev:auth-required'
export const AUTH_RECOVERED_EVENT = 'dockrev:auth-recovered'

/**
 * Only two conclusions block every feature: no acceptable identity (401
 * auth_required) and an authenticated non-administrator (403 forbidden). Every
 * other error stays page-level.
 */
export function isAuthBlockConclusion(status?: number | null, code?: string | null): boolean {
  return (status === 401 && code === 'auth_required') || (status === 403 && code === 'forbidden')
}

/** Only plain path characters: no backslash, tab, newline, or `//` authority form. */
const SAME_ORIGIN_PATH = /^\/[\w\-./~]*$/

/**
 * A server-declared same-origin path, or null. A leading `/` alone is not enough: the URL parser
 * folds `\\` into `/` and drops tabs and newlines, so `/\evil.test` or `/\t/evil.test` would
 * otherwise leave the origin.
 */
function sameOriginPath(path: string | null | undefined): string | null {
  const trimmed = (path ?? '').trim()
  if (!trimmed.startsWith('//') && SAME_ORIGIN_PATH.test(trimmed)) return trimmed
  return null
}

/** Absolute browser destination for a server-declared auth path. */
export function authNavigationUrl(path: string | null | undefined): string | null {
  const relative = sameOriginPath(path)
  return relative ? `${API_BASE}${relative}` : null
}

export function isAnonymousPublicApiRequest(path: string, method = 'GET'): boolean {
  const normalizedPath = path.split('?')[0] ?? path
  const upperMethod = method.toUpperCase()
  if (upperMethod === 'GET' && (normalizedPath === '/api/health' || normalizedPath === '/api/version')) {
    return true
  }
  if (upperMethod === 'GET' && normalizedPath === '/api/public/navigation') {
    return true
  }
  if (upperMethod === 'GET' && normalizedPath.startsWith('/api/homepage-icons/')) {
    return true
  }
  return normalizedPath.startsWith('/api/webhooks/')
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null
}

function nullableString(value: unknown): string | null | undefined {
  return typeof value === 'string' || value === null ? (value as string | null) : undefined
}

function normalizeDetailsScheme(value: unknown): AuthScheme | undefined {
  if (typeof value !== 'string') return undefined
  const scheme = value.trim().toLowerCase()
  return scheme === 'forward' || scheme === 'oidc' || scheme === 'public' ? scheme : undefined
}

function asAuthRequiredDetails(details: unknown): AuthRequiredDetails | null {
  if (!isRecord(details)) return null
  const currentGroups = Array.isArray(details.currentGroups)
    ? details.currentGroups.filter((value): value is string => typeof value === 'string')
    : undefined
  return {
    reason: typeof details.reason === 'string' ? details.reason : undefined,
    message: typeof details.message === 'string' ? details.message : undefined,
    scheme: normalizeDetailsScheme(details.scheme),
    loginUrl: nullableString(details.loginUrl),
    logoutUrl: nullableString(details.logoutUrl),
    identityProviderIssuer: nullableString(details.identityProviderIssuer),
    forwardHeaderName: typeof details.forwardHeaderName === 'string' ? details.forwardHeaderName : undefined,
    groupHeaderName: typeof details.groupHeaderName === 'string' ? details.groupHeaderName : undefined,
    authorizationMode: typeof details.authorizationMode === 'string' ? details.authorizationMode : undefined,
    allowedUserMasked:
      typeof details.allowedUserMasked === 'string' || details.allowedUserMasked === null
        ? (details.allowedUserMasked as string | null)
        : undefined,
    allowedGroupMasked:
      typeof details.allowedGroupMasked === 'string' || details.allowedGroupMasked === null
        ? (details.allowedGroupMasked as string | null)
        : undefined,
    currentUser:
      typeof details.currentUser === 'string' || details.currentUser === null
        ? (details.currentUser as string | null)
        : undefined,
    currentGroups,
    avatarUrl:
      typeof details.avatarUrl === 'string' || details.avatarUrl === null
        ? (details.avatarUrl as string | null)
        : undefined,
  }
}

export function dispatchAuthRequired(input: {
  status?: number | null
  code?: string | null
  message: string
  details?: unknown
}) {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return
  const status = input.status ?? 0
  const code = input.code ?? ''
  if (!isAuthBlockConclusion(status, code)) return
  window.dispatchEvent(
    new CustomEvent(AUTH_REQUIRED_EVENT, {
      detail: {
        status,
        code,
        message: input.message,
        details: asAuthRequiredDetails(input.details),
      } satisfies AuthFailure,
    }),
  )
}

export function dispatchAuthRecovered() {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return
  window.dispatchEvent(new CustomEvent(AUTH_RECOVERED_EVENT))
}

/**
 * Ends the login session through the server's own logout endpoint. Returns false
 * when the deployment exposes no logout path at all.
 */
async function postAuthLogout(logoutUrl: string | null | undefined): Promise<boolean> {
  const target = sameOriginPath(logoutUrl)
  if (!target) return false
  await fetch(`${API_BASE}${target}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  })
  return true
}

/**
 * Ends the session when the deployment exposes a logout path, then navigates.
 *
 * The default reload re-runs the app as the visitor the deployment still recognizes. A confirmed
 * non-administrator needs the login route instead: ending Dockrev's session does not end the
 * identity provider's own session, so only a fresh login can change the subject.
 */
export async function signOutAndReload(
  logoutUrl: string | null | undefined,
  next?: string | null,
): Promise<void> {
  try {
    await postAuthLogout(logoutUrl)
  } catch {
    // An unreachable logout endpoint must not trap the operator in the console.
  }
  if (next) window.location.assign(next)
  else window.location.reload()
}
