import { beforeEach, describe, expect, test } from 'bun:test'

import type { HomepageNavItem } from '../src/api'
import { buildCatalogCommands, orderServiceActions, type CatalogActions } from '../src/commandPalette/catalog'
import {
  COMMAND_USAGE_HALF_LIFE_MS,
  clearCommandUsage,
  commandUsageScores,
  recordCommandUse,
  seedCommandUsage,
} from '../src/commandPalette/frequency'
import { filterCommands } from '../src/commandPalette/match'
import type { CommandFolder, CommandItem } from '../src/commandPalette/types'

function navItem(
  serviceId: string,
  stackId: string,
  extra: {
    serviceName?: string
    stackName?: string
    href?: string | null
    imageRef?: string
    candidate?: boolean
  } = {},
): HomepageNavItem {
  return {
    serviceId,
    stackId,
    serviceName: extra.serviceName ?? serviceId,
    stackName: extra.stackName ?? stackId,
    imageRef: extra.imageRef ?? `ghcr.io/acme/${serviceId}:1.0`,
    homepage: { name: extra.serviceName ?? serviceId, href: extra.href ?? null },
    candidate:
      extra.candidate === false
        ? null
        : { tag: '1.1', resolvedTag: '1.1', digest: 'sha256:candidate', archMatch: 'match', arch: ['amd64'] },
  } as unknown as HomepageNavItem
}

function actions(): CatalogActions & { calls: string[]; skips: boolean[] } {
  const calls: string[] = []
  const skips: boolean[] = []
  return {
    calls,
    skips,
    openService: (target) => calls.push(`service:${target.stackId}/${target.serviceId}/${target.section ?? 'overview'}`),
    openStack: (stackId) => calls.push(`stack:${stackId}`),
    openSite: (site) => calls.push(`site:${site}`),
    currentPath: () => '/',
    runServiceIntent: (target, action, options) => {
      skips.push(options?.skipConfirm === true)
      calls.push(`${action}:${target.serviceId}`)
    },
    copyText: (value) => calls.push(`copy:${value}`),
    serviceHref: (target) =>
      `/services/${target.stackId}/${target.serviceId}${target.section && target.section !== 'overview' ? `/${target.section}` : ''}`,
    stackHref: (stackId) => `/services/${stackId}`,
  }
}

function childrenOf(item: CommandItem): CommandItem[] {
  if (!item.children) throw new Error(`${item.id} is not a folder`)
  return [...item.children()]
}

function find(items: readonly CommandItem[], title: string): CommandItem | undefined {
  return items.find((item) => item.title === title)
}

describe('command palette catalog', () => {
  beforeEach(() => {
    clearCommandUsage()
  })

  test('lists one entry per service and one per stack', () => {
    const commands = buildCatalogCommands(
      [navItem('api', 'web'), navItem('db', 'web'), navItem('cache', 'infra')],
      actions(),
    )

    expect(commands.map((item) => item.title)).toEqual(['api', 'db', 'cache', 'Stack web', 'Stack infra'])
    expect(commands.every((item) => item.group === 'catalog')).toBe(true)
  })

  test('pins the site and the detail page, then cold-starts update / versions / monitoring', () => {
    expect(orderServiceActions().slice(0, 5)).toEqual(['site', 'open', 'update', 'versions', 'monitoring'])
  })

  test('moves a used action up without ever disturbing the pinned rows', () => {
    for (let run = 0; run < 5; run += 1) recordCommandUse('logs')
    expect(orderServiceActions().slice(0, 3)).toEqual(['site', 'open', 'logs'])

    for (let run = 0; run < 20; run += 1) recordCommandUse('copy')
    expect(orderServiceActions().slice(0, 2)).toEqual(['site', 'open'])
    expect(orderServiceActions()[2]).toBe('copy')
  })

  test('lets the cold-start prior fade instead of holding a permanent lead', () => {
    const start = 2_000_000
    seedCommandUsage({ update: 3 }, start)

    expect(commandUsageScores(start).update).toBe(3)
    expect(commandUsageScores(start + 2 * COMMAND_USAGE_HALF_LIFE_MS).update).toBeCloseTo(0.75, 6)

    const later = start + 2 * COMMAND_USAGE_HALF_LIFE_MS
    recordCommandUse('preview', later)
    expect(commandUsageScores(later).preview).toBeCloseTo(1, 6)
    // Seeded again, the prior must stay where it was: a reseed would hand it a
    // fresh 3 and make the head start permanent.
    seedCommandUsage({ update: 3 }, later)
    expect(commandUsageScores(later).update).toBeCloseTo(0.75, 6)

    // Two orders that neither fallback produces on its own: `copy` sorts last in
    // the ranked array, `versions` sorts last by name.
    const byCopy = orderServiceActions({ copy: 3, versions: 1 })
    expect(byCopy.indexOf('copy')).toBeLessThan(byCopy.indexOf('versions'))
    const byVersions = orderServiceActions({ versions: 3, backup: 1 })
    expect(byVersions.indexOf('versions')).toBeLessThan(byVersions.indexOf('backup'))
  })

  test('ranks every service the same way, including one with no homepage', () => {
    const commands = buildCatalogCommands(
      [
        navItem('api', 'web', { href: 'https://api.test' }),
        navItem('db', 'web'),
        navItem('cache', 'infra', { href: 'https://cache.test' }),
      ],
      actions(),
    )
    const orders = commands
      .filter((item) => item.id.startsWith('service:'))
      .map((item) => childrenOf(item).map((child) => child.title))

    expect(orders).toHaveLength(3)
    expect(orders.every((order) => order.length === 13)).toBe(true)
    expect(new Set(orders.map((order) => order.join('|'))).size).toBe(1)
    expect(new Set(orders[0]).size).toBe(13)
  })

  test('orders the drilled-in rows by recorded use, not by a fixed list', () => {
    for (let run = 0; run < 5; run += 1) recordCommandUse('copy')

    const [service] = buildCatalogCommands([navItem('api', 'web')], actions())
    const rows = childrenOf(service)

    expect(rows.slice(0, 2).map((row) => row.title)).toEqual(['打开站点', '打开服务详情'])
    expect(rows[2]?.title).toBe('复制镜像引用')
  })

  test('disables update and preview when the service has no candidate', () => {
    const [service] = buildCatalogCommands([navItem('api', 'web', { candidate: false })], actions())
    const rows = childrenOf(service)

    expect(find(rows, '更新服务')?.disabled).toBe(true)
    expect(find(rows, '更新服务')?.disabledReason).toBe('暂无候选版本，无法更新')
    expect(find(rows, '预览更新')?.disabled).toBe(true)
    expect(find(rows, '预览更新')?.disabledReason).toBe('暂无候选版本，无法预览')
    expect(find(rows, '回滚服务')?.disabled).toBe(false)
  })

  test('records a use when a row actually runs', () => {
    const [service] = buildCatalogCommands([navItem('api', 'web')], actions())
    // Building the list must not count as using it, or every rendered row would
    // climb on its own.
    expect(commandUsageScores().logs ?? 0).toBe(0)

    const logs = find(childrenOf(service), '日志')
    logs?.run?.()

    expect(commandUsageScores().logs).toBeCloseTo(1, 6)
  })

  test('lets a stale habit fall behind a fresher one', () => {
    const start = 1_000_000
    for (let run = 0; run < 4; run += 1) recordCommandUse('backup', start)

    const halfLifeLater = start + COMMAND_USAGE_HALF_LIFE_MS
    expect(commandUsageScores(halfLifeLater).backup).toBeCloseTo(2, 6)

    for (let run = 0; run < 3; run += 1) recordCommandUse('settings', halfLifeLater)
    const order = orderServiceActions(commandUsageScores(halfLifeLater))

    expect(order.indexOf('settings')).toBeLessThan(order.indexOf('backup'))
  })

  test('a clock that steps backwards cannot inflate a count', () => {
    const start = 2_000_000
    recordCommandUse('logs', start)
    // Two half-lives earlier: a negative elapsed multiplies instead of decaying.
    recordCommandUse('logs', start - 2 * COMMAND_USAGE_HALF_LIFE_MS)

    expect(commandUsageScores(start).logs).toBeCloseTo(2, 6)
    // Read at the stale stamp: without the read-side clamp the negative elapsed
    // would double the count instead of holding it.
    expect(commandUsageScores(start - COMMAND_USAGE_HALF_LIFE_MS).logs).toBeCloseTo(2, 6)
  })

  test('drills a service into its actions and routes them through the injected actions', () => {
    const deps = actions()
    const [service] = buildCatalogCommands([navItem('api', 'web', { href: 'https://api.test' })], deps)
    const actionsList = childrenOf(service)

    const open = find(actionsList, '打开服务详情')
    // The row names its destination. It used to print its route as well, and on
    // a real service that path is two ULIDs long: it pushed the title out.
    expect(open?.hint ?? '').not.toContain('/services/')
    if (open?.run) open.run()
    expect(deps.calls).toEqual(['service:web/api/overview'])

    const logs = find(actionsList, '日志')
    expect(logs?.hint ?? '').not.toContain('/services/')
    if (logs?.run) logs.run()
    expect(deps.calls).toEqual(['service:web/api/overview', 'service:web/api/logs'])

    const site = find(actionsList, '打开站点')
    expect(site?.disabled).toBe(false)
    if (site?.run) site.run()
    expect(deps.calls.at(-1)?.startsWith('site:https://api.test')).toBe(true)

    const update = find(actionsList, '更新服务')
    if (update?.run) update.run()
    expect(deps.calls.at(-1)).toBe('update:api')
  })

  test('a row that points at the page on screen is disabled instead of pushed twice', () => {
    const deps = actions()
    const folder = buildCatalogCommands([navItem('api', 'web')], deps).find((item) => item.id === 'service:api')
    if (!folder) throw new Error('expected a service folder')

    deps.currentPath = () => '/services/web/api'
    const rows = childrenOf(folder)
    expect(find(rows, '打开服务详情')?.disabled).toBe(true)
    expect(find(rows, '打开服务详情')?.disabledReason).toBe('当前所在页面')
    // Another section of the same service is a real destination, not the page.
    expect(find(rows, '版本与更新')?.disabled).toBeUndefined()

    deps.currentPath = () => '/services/web/api/versions'
    expect(find(childrenOf(folder), '版本与更新')?.disabled).toBe(true)
  })

  test('gives the mutating actions a confirmation panel and skips the page dialog', () => {
    const deps = actions()
    const [service] = buildCatalogCommands([navItem('api', 'web', { href: 'https://api.test' })], deps)
    const actionsList = childrenOf(service)

    const update = find(actionsList, '更新服务')
    expect(update?.panel?.heading).toBe('更新服务')
    expect(update?.panel?.confirmLabel).toBe('确认更新')
    expect(update?.panel?.facts?.[0]?.value).toBe('ghcr.io/acme/api:1.0')
    if (update?.run) update.run()

    const rollback = find(actionsList, '回滚服务')
    expect(rollback?.panel?.danger).toBe(true)
    if (rollback?.run) rollback.run()

    const preview = find(actionsList, '预览更新')
    expect(preview?.panel?.heading).toBe('预览更新')
    if (preview?.run) preview.run()

    expect(deps.skips).toEqual([true, true, false])
    expect(find(actionsList, '日志')?.panel).toBeUndefined()
    expect(find(actionsList, '打开服务详情')?.panel).toBeUndefined()
  })

  test('keeps the site action but explains why it is unavailable without a homepage', () => {
    const deps = actions()
    const [service] = buildCatalogCommands([navItem('api', 'web')], deps)
    const site = find(childrenOf(service), '打开站点')

    expect(site?.disabled).toBe(true)
    expect(site?.disabledReason).toBe('此服务没有配置首页地址')
    if (site?.run) site.run()
    expect(deps.calls).toEqual([])
  })

  test('expands a stack into its own detail action plus its services', () => {
    const deps = actions()
    const commands = buildCatalogCommands([navItem('api', 'web'), navItem('db', 'web')], deps)
    const stack = commands.find((item) => item.id === 'stack:web') as CommandFolder
    const stackActions = childrenOf(stack)

    expect(stackActions.map((item) => item.title)).toEqual(['打开 Stack 详情', 'api', 'db'])

    const open = stackActions[0]
    if (open.run) open.run()
    expect(deps.calls).toEqual(['stack:web'])

    const nested = find(stackActions, 'db')
    expect(nested?.children?.().some((item) => item.title === '回滚服务')).toBe(true)
  })

  test('searches the second level by its own keywords', () => {
    const [service] = buildCatalogCommands([navItem('api', 'web')], actions())

    expect(filterCommands(childrenOf(service), '日志').map((item) => item.title)).toEqual(['日志'])
    expect(filterCommands(childrenOf(service), 'rollback').map((item) => item.title)).toEqual(['回滚服务'])
    expect(filterCommands(childrenOf(service), '登录')).toEqual([])
  })
})
