import { describe, expect, test } from 'bun:test'

import { buildPublicCommands } from '../src/publicNavigationCommands'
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
})
