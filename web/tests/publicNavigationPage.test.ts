import { describe, expect, test } from 'bun:test'

import {
  buildPublicCommands,
  canManage,
  publicAccountSwitchTarget,
} from '../src/publicNavigationCommands'
import {
  publicAccountView,
  publicNavigationEmptyState,
  settlePublicNavigation,
} from '../src/pages/publicNavigationState'
import type { PublicNavigationCategory, PublicNavigationViewer } from '../src/api'

const categories: PublicNavigationCategory[] = [
  {
    name: 'Developer',
    entries: [
      { name: 'Acme API', description: 'Primary API', icon: 'si-github', href: 'https://api.example.com/', status: 'running' },
    ],
  },
  {
    name: 'Monitoring',
    entries: [
      { name: 'Loki', description: 'Logs', href: 'https://logs.example.com/', status: 'unknown' },
    ],
  },
]

function commandIds(viewer: PublicNavigationViewer) {
  return buildPublicCommands(viewer, categories, () => {}).map((command) => command.id)
}

async function flushAsync() {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

describe('public navigation command scope', () => {
  test('an unauthorized visitor only receives public navigation and login', () => {
    const ids = commandIds({ conclusion: 'unauthorized', loginUrl: '/api/auth/login' })
    expect(ids).toEqual([
      'public-category-0',
      'public-service-0-0',
      'public-category-1',
      'public-service-1-0',
      'public-login',
    ])
    expect(buildPublicCommands({ conclusion: 'unauthorized' }, categories, () => {})).toHaveLength(4)
  })

  test('a forbidden visitor receives public navigation and logout without management commands', () => {
    const commands = buildPublicCommands(
      { conclusion: 'forbidden', displayName: 'bob', logoutUrl: '/api/auth/logout' },
      categories,
      () => {},
    )
    expect(commands.map((command) => command.id)).toContain('public-logout')
    expect(commands.map((command) => command.id)).not.toContain('public-login')
    expect(commands.every((command) => command.group === 'public')).toBe(true)
  })

  test('administrators keep public navigation entries while management commands stay in the admin palette', () => {
    const commands = buildPublicCommands(
      { conclusion: 'administrator', displayName: 'alice', logoutUrl: '/api/auth/logout' },
      categories,
      () => {},
    )
    expect(commands.map((command) => command.group)).toEqual([
      'public',
      'public',
      'public',
      'public',
      'public',
    ])
    expect(commands.map((command) => command.id)).not.toContain('navigate-overview')
    expect(commands.map((command) => command.id)).toContain('public-logout')
  })

  test('canManage allows only administrator and public mode viewers', () => {
    expect(canManage({ conclusion: 'administrator' })).toBe(true)
    expect(canManage({ conclusion: 'public_mode' })).toBe(true)
    expect(canManage({ conclusion: 'unauthorized' })).toBe(false)
    expect(canManage({ conclusion: 'forbidden', displayName: 'bob' })).toBe(false)
  })

  test('forbidden logout switches account through the login route', async () => {
    const originalFetch = globalThis.fetch
    const originalWindow = (globalThis as { window?: unknown }).window
    const fetched: string[] = []
    const assigned: string[] = []
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      fetched.push(String(input))
      return new Response(null, { status: 204 })
    }) as typeof fetch
    ;(globalThis as { window?: unknown }).window = {
      location: { assign: (target: string) => assigned.push(target) },
    }

    try {
      const viewer: PublicNavigationViewer = {
        conclusion: 'forbidden',
        displayName: 'bob',
        loginUrl: '/api/auth/login',
        logoutUrl: '/api/auth/logout',
      }
      expect(publicAccountSwitchTarget(viewer)).toBe('/api/auth/login?switch=1')
      const logout = buildPublicCommands(viewer, categories, () => {}).find(
        (command) => command.id === 'public-logout',
      )
      expect(logout).toBeDefined()
      logout?.run()
      await flushAsync()
      expect(fetched).toEqual(['/api/auth/logout'])
      expect(assigned).toEqual(['/api/auth/login?switch=1'])
    } finally {
      globalThis.fetch = originalFetch
      ;(globalThis as { window?: unknown }).window = originalWindow
    }
  })

  test('public account presentation follows every viewer conclusion', () => {
    expect(
      publicAccountView({ conclusion: 'unauthorized', loginUrl: '/api/auth/login' }),
    ).toEqual({ kind: 'login', loginTarget: '/api/auth/login' })
    expect(publicAccountView({ conclusion: 'unauthorized' })).toEqual({ kind: 'static' })
    expect(
      publicAccountView({
        conclusion: 'forbidden',
        displayName: 'bob',
        loginUrl: '/api/auth/login',
        logoutUrl: '/api/auth/logout',
      }),
    ).toEqual({
      kind: 'menu',
      label: 'bob',
      avatarUrl: null,
      canEnterConsole: false,
      logoutUrl: '/api/auth/logout',
      switchTarget: '/api/auth/login?switch=1',
    })
    expect(
      publicAccountView({ conclusion: 'administrator', displayName: 'alice', logoutUrl: '/api/auth/logout' }),
    ).toMatchObject({ kind: 'menu', label: 'alice', canEnterConsole: true, switchTarget: null })
    expect(publicAccountView({ conclusion: 'public_mode' })).toMatchObject({
      kind: 'menu',
      label: '公开模式',
      canEnterConsole: true,
      logoutUrl: null,
      switchTarget: null,
    })
  })

  test('refresh failure retains the previous data while success clears the error', () => {
    const previousData = {
      generatedAt: '2026-01-01T00:00:00Z',
      viewer: { conclusion: 'unauthorized' as const },
      categories,
    }
    const previous = { data: previousData, error: null }
    expect(
      settlePublicNavigation(previous, { ok: false, error: new Error('service down') }),
    ).toEqual({ data: previousData, error: 'service down' })
    expect(
      settlePublicNavigation(previous, { ok: false, error: 'offline' }),
    ).toEqual({ data: previousData, error: '公开导航暂时不可用' })

    const nextData = { ...previousData, generatedAt: '2026-01-01T00:01:00Z' }
    expect(settlePublicNavigation(previous, { ok: true, data: nextData })).toEqual({
      data: nextData,
      error: null,
    })
  })

  test('empty state picks loading, unavailable and empty surfaces', () => {
    expect(publicNavigationEmptyState(null, null, true)).toBe('loading')
    expect(publicNavigationEmptyState(null, 'offline', false)).toBe('unavailable')
    expect(
      publicNavigationEmptyState(
        { generatedAt: '2026-01-01T00:00:00Z', viewer: { conclusion: 'unauthorized' }, categories: [] },
        null,
        false,
      ),
    ).toBe('empty')
    expect(publicNavigationEmptyState(null, 'offline', true)).toBe('loading')
  })
})
