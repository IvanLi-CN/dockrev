import { describe, expect, test } from 'bun:test'

import { edgeRenderedIndex, filterCommands, nextRenderedIndex } from '../src/commandPalette/match'
import { readRegisteredCommands, registerCommands } from '../src/commandPalette/registry'
import { rowTail } from '../src/commandPalette/rowTail'
import type { CommandItem } from '../src/commandPalette/types'

function command(overrides: Partial<CommandItem> & { id: string; title: string }): CommandItem {
  return { group: 'navigate', run: () => {}, ...overrides }
}

// The exact shape the palette used to print on a service row.
const ULID_ROUTE = '/services/stk_01M8VW2KSCCTFWS4RM4T67P0Z4/svc_01M9DTMXB0W43Z4BZBA8PA4WPV/versions'

describe('command palette row tail', () => {
  test('never puts an app route on a row: it is internal navigation with no reader value', () => {
    expect(rowTail(command({ id: 'versions', title: '版本与更新', hint: ULID_ROUTE }))).toBeNull()
    expect(rowTail(command({ id: 'queue', title: '任务队列', hint: '/queue' }))).toBeNull()
    expect(rowTail(command({ id: 'job', title: '更新服务', hint: '/queue/job_01M9DTMX' }))).toBeNull()
  })

  test('keeps a same-origin site path: a leading slash is not proof of internal', () => {
    // normalizeHomepageHref accepts /docs as a service homepage on this origin.
    expect(rowTail(command({ id: 'docs', title: '打开站点', hint: '/docs' }))).toBe('/docs')
    expect(rowTail(command({ id: 'health', title: '打开站点', hint: '/healthz?probe=1' }))).toBe('/healthz?probe=1')
  })

  test('keeps a tail that says something the title does not', () => {
    expect(rowTail(command({ id: 'site', title: '打开站点', hint: 'https://api.test' }))).toBe('https://api.test')
    expect(rowTail(command({ id: 'stack', title: 'Postgres', hint: 'web' }))).toBe('web')
    expect(rowTail(command({ id: 'members', title: 'Stack web', hint: '3 个服务' }))).toBe('3 个服务')
  })

  test('shows the reason instead of the hint on a disabled row, and never nothing', () => {
    const refused = command({
      id: 'update',
      title: '更新服务',
      hint: ULID_ROUTE,
      disabled: true,
      disabledReason: '暂无候选版本，无法更新',
    })

    expect(rowTail(refused)).toBe('暂无候选版本，无法更新')
    expect(rowTail(command({ id: 'unknown', title: '更新服务', disabled: true }))).toBe('当前不可用')
  })
})

describe('command palette matching', () => {
  test('ranks an exact title above a prefix above a substring', () => {
    const items = [
      command({ id: 'substring', title: '立即清理' }),
      command({ id: 'prefix', title: '清理候选' }),
      command({ id: 'exact', title: '清理' }),
    ]

    expect(filterCommands(items, '清理').map((item) => item.id)).toEqual(['exact', 'prefix', 'substring'])
  })

  test('requires every token to match the title or a keyword', () => {
    const items = [
      command({ id: 'stack', title: '打开 Stack 详情', keywords: ['stack-details'] }),
      command({ id: 'other', title: '删除跟踪仓库', keywords: ['webhook'] }),
    ]

    expect(filterCommands(items, 'stack 详情').map((item) => item.id)).toEqual(['stack'])
    expect(filterCommands(items, '详情 webhook')).toEqual([])
  })

  test('matches keywords when the title does not contain the query', () => {
    const items = [command({ id: 'cleanup', title: '清理', keywords: ['prune'] })]

    expect(filterCommands(items, 'prune').map((item) => item.id)).toEqual(['cleanup'])
  })

  test('keeps disabled commands searchable', () => {
    const items = [command({ id: 'rollback', title: '回滚', disabled: true, disabledReason: '当前服务没有回滚目标' })]

    expect(filterCommands(items, '回滚').map((item) => item.id)).toEqual(['rollback'])
  })

  test('skips disabled commands when moving the selection and wraps around', () => {
    const items = [
      command({ id: 'a', title: 'A' }),
      command({ id: 'b', title: 'B', disabled: true }),
      command({ id: 'c', title: 'C' }),
    ]
    const order = [0, 1, 2]

    expect(nextRenderedIndex(items, order, 0, 1)).toBe(2)
    expect(nextRenderedIndex(items, order, 2, 1)).toBe(0)
    expect(nextRenderedIndex(items, order, 0, -1)).toBe(2)
    expect(edgeRenderedIndex(items, [1, 2, 0], 'first')).toBe(2)
    expect(edgeRenderedIndex(items, [1], 'first')).toBe(1)
  })

  test('steps along the rendered order, not the registration order', () => {
    // Registered 偏好 → 导航 → 导航 → 运维, drawn 运维 → 导航 → 导航 → 偏好: an
    // index step from the first row would land three rows away on screen.
    const items = [
      command({ id: 'prefs', title: '偏好', group: 'prefs' }),
      command({ id: 'nav-a', title: '导航 A', group: 'navigate' }),
      command({ id: 'nav-b', title: '导航 B', group: 'navigate' }),
      command({ id: 'op', title: '运维', group: 'operations' }),
    ]
    const order = [3, 1, 2, 0]

    expect(nextRenderedIndex(items, order, 3, 1)).toBe(1)
    expect(nextRenderedIndex(items, order, 2, 1)).toBe(0)
    expect(nextRenderedIndex(items, order, 0, 1)).toBe(3)
    expect(nextRenderedIndex(items, order, 0, -1)).toBe(2)
    expect(edgeRenderedIndex(items, order, 'last')).toBe(0)
  })

  test('an all-disabled list still tells the two edges apart', () => {
    const items = [
      command({ id: 'a', title: 'A', disabled: true }),
      command({ id: 'b', title: 'B', disabled: true }),
    ]

    expect(edgeRenderedIndex(items, [0, 1], 'first')).toBe(0)
    expect(edgeRenderedIndex(items, [0, 1], 'last')).toBe(1)
  })
})

describe('command palette registry', () => {
  test('publishes registrations in order and removes them on dispose', () => {
    const first = registerCommands('test-first', { items: [command({ id: 'one', title: 'One' })] })
    const second = registerCommands('test-second', { items: [command({ id: 'two', title: 'Two' })] })

    expect(readRegisteredCommands().map((item) => item.id)).toEqual(['one', 'two'])

    first()
    expect(readRegisteredCommands().map((item) => item.id)).toEqual(['two'])

    second()
    expect(readRegisteredCommands()).toEqual([])
  })

  test('replaces a registration for the same owner instead of duplicating it', () => {
    const first = registerCommands('test-replace', { items: [command({ id: 'old', title: 'Old' })] })
    const second = registerCommands('test-replace', { items: [command({ id: 'new', title: 'New' })] })

    expect(readRegisteredCommands().map((item) => item.id)).toEqual(['new'])

    // Disposing the stale registration must not remove the newer one.
    first()
    expect(readRegisteredCommands().map((item) => item.id)).toEqual(['new'])

    second()
    expect(readRegisteredCommands()).toEqual([])
  })

  test('re-registering the same list keeps the published snapshot', () => {
    const items = [command({ id: 'same', title: 'Same' })]
    const dispose = registerCommands('test-same', { items })
    const published = readRegisteredCommands()

    // A page that re-renders with an equal list must not wake subscribers: the
    // open dialog would rebuild its rows and re-run the scroll effect for nothing.
    const again = registerCommands('test-same', { items })
    expect(readRegisteredCommands()).toBe(published)

    dispose()
    again()
  })
})
