import { afterEach, describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { apiFetch, type SettingsResponse } from '../src/api'
import {
  AUTH_REQUIRED_EVENT,
  authNavigationUrl,
  isAnonymousPublicApiRequest,
  isAuthBlockConclusion,
  type AuthFailure,
} from '../src/authBoundary'
import { mockAuthzRejection } from '../src/mock/dockrevMockApi/authz'
import { UnauthorizedPage } from '../src/pages/UnauthorizedPage'
import {
  buildFallbackTopbarAuthIdentity,
  buildTopbarAuthIdentityFromSettings,
} from '../src/topbarAuthIdentity'

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
  delete (globalThis as { window?: unknown }).window
})

function settingsAuth(patch: Partial<SettingsResponse['auth']> = {}): SettingsResponse['auth'] {
  return {
    scheme: 'forward',
    forwardHeaderName: 'X-Forwarded-User',
    groupHeaderName: 'Remote-Groups',
    allowAnonymousInDev: false,
    authorizationMode: 'user_or_group',
    allowedUserMasked: null,
    allowedGroupMasked: null,
    currentUser: null,
    currentGroups: [],
    matchedBy: 'user',
    loginUrl: null,
    logoutUrl: null,
    identityProviderIssuer: null,
    ...patch,
  }
}

function captureAuthEvents(): Array<{ type: string; detail?: AuthFailure }> {
  const events: Array<{ type: string; detail?: AuthFailure }> = []
  ;(globalThis as { window?: unknown }).window = {
    dispatchEvent: (event: CustomEvent<AuthFailure>) => {
      events.push({ type: event.type, detail: event.detail })
      return true
    },
  }
  return events
}

function stubJsonResponse(status: number, body: unknown) {
  globalThis.fetch = (async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    })) as unknown as typeof fetch
}

describe('auth boundary helpers', () => {
  test('keeps only health/version/public navigation/icon proxy/webhooks in the anonymous public set', () => {
    expect(isAnonymousPublicApiRequest('/api/health')).toBe(true)
    expect(isAnonymousPublicApiRequest('/api/version')).toBe(true)
    expect(isAnonymousPublicApiRequest('/api/public/navigation')).toBe(true)
    expect(isAnonymousPublicApiRequest('/api/homepage-icons/iconify/simple-icons/github.svg')).toBe(true)
    expect(isAnonymousPublicApiRequest('/api/webhooks/trigger', 'POST')).toBe(true)
    expect(isAnonymousPublicApiRequest('/api/webhooks/github-packages', 'POST')).toBe(true)

    expect(isAnonymousPublicApiRequest('/api/public/navigation', 'POST')).toBe(false)
    expect(isAnonymousPublicApiRequest('/api/homepage-icons/iconify/simple-icons/github.svg', 'POST')).toBe(false)
    expect(isAnonymousPublicApiRequest('/api/deploy-check/report')).toBe(false)
    expect(isAnonymousPublicApiRequest('/api/settings')).toBe(false)
    expect(isAnonymousPublicApiRequest('/supervisor/health')).toBe(false)
  })

  test('only the two authorization conclusions block the console', () => {
    expect(isAuthBlockConclusion(401, 'auth_required')).toBe(true)
    expect(isAuthBlockConclusion(403, 'forbidden')).toBe(true)
    expect(isAuthBlockConclusion(401, 'forbidden')).toBe(false)
    expect(isAuthBlockConclusion(403, 'auth_required')).toBe(false)
    expect(isAuthBlockConclusion(500, 'auth_required')).toBe(false)
    expect(isAuthBlockConclusion(undefined, 'auth_required')).toBe(false)
  })
})

describe('global auth block transport', () => {
  test('dispatches the block event for 401 auth_required with scheme and login path', async () => {
    const events = captureAuthEvents()
    stubJsonResponse(401, {
      error: {
        code: 'auth_required',
        message: 'auth required',
        details: {
          scheme: 'oidc',
          reason: 'identity_missing',
          loginUrl: '/api/auth/login',
          authorizationMode: 'user_or_group',
          allowedUserMasked: null,
          allowedGroupMasked: 'dockrev-admins',
          currentUser: null,
          currentGroups: [],
          avatarUrl: null,
          forwardHeaderName: 'X-Forwarded-User',
          groupHeaderName: 'Remote-Groups',
        },
      },
    })

    await expect(apiFetch('/api/settings')).rejects.toMatchObject({ status: 401, code: 'auth_required' })

    expect(events).toHaveLength(1)
    expect(events[0]?.type).toBe(AUTH_REQUIRED_EVENT)
    expect(events[0]?.detail?.status).toBe(401)
    expect(events[0]?.detail?.code).toBe('auth_required')
    expect(events[0]?.detail?.message).toBe('auth required')
    expect(events[0]?.detail?.details?.scheme).toBe('oidc')
    expect(events[0]?.detail?.details?.loginUrl).toBe('/api/auth/login')
    expect(events[0]?.detail?.details?.reason).toBe('identity_missing')
  })

  test('dispatches the same block event for 403 forbidden', async () => {
    const events = captureAuthEvents()
    stubJsonResponse(403, {
      error: {
        code: 'forbidden',
        message: 'forbidden',
        details: {
          scheme: 'oidc',
          reason: 'authz_not_administrator',
          loginUrl: '/api/auth/login',
          logoutUrl: '/api/auth/logout',
          currentUser: 'bob',
          currentGroups: ['ops'],
          allowedGroupMasked: 'dockrev-admins',
        },
      },
    })

    await expect(apiFetch('/api/settings')).rejects.toMatchObject({ status: 403, code: 'forbidden' })

    expect(events).toHaveLength(1)
    expect(events[0]?.detail?.status).toBe(403)
    expect(events[0]?.detail?.code).toBe('forbidden')
    expect(events[0]?.detail?.details?.reason).toBe('authz_not_administrator')
    expect(events[0]?.detail?.details?.currentUser).toBe('bob')
  })

  test('leaves page-level failures to the page that caused them', async () => {
    const events = captureAuthEvents()
    stubJsonResponse(403, { error: { code: 'token_scope_missing', message: 'scope' } })

    await expect(apiFetch('/api/settings')).rejects.toMatchObject({ status: 403, code: 'token_scope_missing' })
    expect(events).toHaveLength(0)
  })
})

describe('unauthorized page follows the declared scheme', () => {
  test('401 under forward auth blames the missing proxy headers', () => {
    const html = renderToStaticMarkup(
      <UnauthorizedPage
        status={401}
        code="auth_required"
        details={{
          scheme: 'forward',
          reason: 'identity_missing',
          forwardHeaderName: 'Remote-User',
          groupHeaderName: 'Remote-Groups',
          allowedGroupMasked: 'dockrev-users',
          currentGroups: [],
        }}
      />,
    )

    expect(html).toContain('当前身份未获 Dockrev 授权')
    expect(html).toContain('入口代理没有传递身份头。')
    expect(html).toContain('用户头')
    expect(html).toContain('Remote-User')
    expect(html).toContain('重新加载')
    expect(html).not.toContain('使用身份提供方登录')
    expect(html).not.toContain('打开自检页')
    expect(html).not.toContain('/deploy-check')
  })

  test('401 under oidc blames the login session and offers the login action', () => {
    const html = renderToStaticMarkup(
      <UnauthorizedPage
        status={401}
        code="auth_required"
        details={{ scheme: 'oidc', reason: 'identity_missing', loginUrl: '/api/auth/login' }}
      />,
    )

    expect(html).toContain('没有有效的登录会话。')
    expect(html).toContain('使用身份提供方登录')
    expect(html).not.toContain('用户头')
    expect(html).not.toContain('组头')
  })

  test('403 renders the same global block with the administrator conclusion', () => {
    const html = renderToStaticMarkup(
      <UnauthorizedPage
        status={403}
        code="forbidden"
        details={{
          scheme: 'oidc',
          reason: 'authz_not_administrator',
          // The server sends both paths with both conclusions; a confirmed non-administrator can
          // only start over by ending the session, never by signing in again.
          loginUrl: '/api/auth/login',
          logoutUrl: '/api/auth/logout',
          currentUser: 'bob',
          currentGroups: ['ops'],
          allowedGroupMasked: 'dockrev-admins',
          identityProviderIssuer: 'https://idp.example.com/realms/dockrev',
        }}
      />,
    )

    expect(html).toContain('已认证，但不是 Dockrev 管理员')
    expect(html).toContain('身份已由身份提供方确认，但不在允许名单内。')
    expect(html).toContain('https://idp.example.com/realms/dockrev')
    expect(html).toContain('bob')
    expect(html).toContain('重新加载')
    // Ending the session is the only way out of a confirmed non-administrator block.
    expect(html).toContain('登出并更换账号')
    expect(html).not.toContain('用户头')
    expect(html).not.toContain('使用身份提供方登录')
  })

  test('the blocked screen stands alone and gives every action one size', () => {
    const html = renderToStaticMarkup(
      <UnauthorizedPage
        status={401}
        code="auth_required"
        details={{ scheme: 'oidc', reason: 'identity_missing', loginUrl: '/api/auth/login' }}
      />,
    )

    // The gate renders its own container instead of borrowing the welcome layout.
    expect(html).toContain('authGateCard')
    expect(html).not.toContain('deployWelcome')
    // Whether the page sits outside the shell is decided in App.tsx and pinned by the demo e2e;
    // asserting it here would only test the string, since this component never emitted the shell.

    // All actions render the same button component, so one CSS rule sizes them together.
    expect(html).toContain('返回导航页')
    const buttons = html.match(/<button[^>]*class="[^"]*"/g) ?? []
    expect(buttons).toHaveLength(3)
    for (const button of buttons) expect(button).toContain('btn')
  })

  test('authNavigationUrl keeps navigation on this origin', () => {
    expect(authNavigationUrl('/api/auth/login')).toBe('/api/auth/login')
    // The URL parser folds a backslash into a slash and drops control characters, so a leading
    // single slash is not by itself a same-origin destination.
    expect(authNavigationUrl('/\\evil.test')).toBeNull()
    expect(authNavigationUrl('/\t/evil.test')).toBeNull()
    expect(authNavigationUrl('//evil.test')).toBeNull()
    // A server-declared absolute URL would hand window.location an arbitrary origin.
    expect(authNavigationUrl('https://evil.test/api/auth/login')).toBeNull()
  })

  test('authz_config_missing names the missing allowlist under every scheme', () => {
    for (const scheme of ['forward', 'oidc'] as const) {
      const html = renderToStaticMarkup(
        <UnauthorizedPage status={401} code="auth_required" details={{ scheme, reason: 'authz_config_missing' }} />,
      )
      expect(html).toContain('没有配置允许的用户或组。')
    }
  })
})

describe('public mode never blocks', () => {
  test('the mock gate allows every request when the deployment declares public mode', () => {
    const blocked = { state: 'blocked', reason: 'identity_missing' } as const

    expect(mockAuthzRejection(blocked, '/api/settings', 'GET', settingsAuth({ scheme: 'forward' }))?.status).toBe(401)
    expect(mockAuthzRejection(blocked, '/api/settings', 'GET', settingsAuth({ scheme: 'oidc' }))?.status).toBe(401)
    expect(
      mockAuthzRejection(
        blocked,
        '/api/settings',
        'GET',
        settingsAuth({ scheme: 'public', authorizationMode: 'public_mode', matchedBy: 'public' }),
      ),
    ).toBeNull()
  })
})

describe('identity source label follows the scheme', () => {
  test('each scheme names its own source', () => {
    expect(buildTopbarAuthIdentityFromSettings(settingsAuth({ scheme: 'forward' })).authSource).toBe('Forward Auth')
    expect(buildTopbarAuthIdentityFromSettings(settingsAuth({ scheme: 'oidc' })).authSource).toBe('OIDC')
    expect(
      buildTopbarAuthIdentityFromSettings(
        settingsAuth({ scheme: 'public', authorizationMode: 'public_mode', matchedBy: 'public', currentUser: null }),
      ).authSource,
    ).toBe('公开模式')
  })

  test('public mode labels its authorization mode and trigger without inventing an identity', () => {
    const identity = buildTopbarAuthIdentityFromSettings(
      settingsAuth({ scheme: 'public', authorizationMode: 'public_mode', matchedBy: 'public', currentUser: null }),
    )

    expect(identity.authorizationMode).toBe('公开模式（不校验身份）')
    expect(identity.matchedBy).toBe('公开访问')
    expect(identity.triggerLabel).toBe('公开模式')
    expect(buildFallbackTopbarAuthIdentity().authSource).toBe('未知方案')
  })
})
