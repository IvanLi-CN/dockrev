import type { Meta, StoryObj } from '@storybook/react'
import { useEffect, useMemo, useState } from 'react'

import { CommandPalette, CommandPaletteTrigger, useCommandHotkey } from '../../commandPalette'
import { closeCommandPalette, openCommandPalette, useRegisterCommands } from '../../commandPalette/registry'
import type { CommandItem } from '../../commandPalette/types'

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

function expectStory(condition: unknown, message: string): asserts condition {
  if (!condition) throw new globalThis.Error(message)
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

function pressKey(element: Element, key: string) {
  element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
}

function optionsIn(doc: Document): HTMLElement[] {
  return Array.from(doc.querySelectorAll<HTMLElement>('[role="option"]'))
}

function optionTexts(doc: Document): string[] {
  return optionsIn(doc).map((option) => option.textContent ?? '')
}

const storyCommands = (log: string[]): CommandItem[] => [
  {
    id: 'story-postgres',
    title: 'Postgres',
    group: 'catalog',
    keywords: ['database', 'web'],
    hint: 'web',
    children: () => [
      {
        id: 'story-postgres-site',
        title: '打开站点',
        group: 'operations',
        disabled: true,
        disabledReason: '此服务没有配置首页地址',
        run: () => {
          log.push('site')
        },
      },
      {
        id: 'story-postgres-open',
        title: '打开服务详情',
        group: 'page',
        run: () => {
          log.push('open-detail')
        },
      },
      {
        id: 'story-postgres-logs',
        title: '日志',
        group: 'page',
        keywords: ['logs'],
        run: () => {
          log.push('logs')
        },
      },
    ],
  },
  {
    id: 'story-site',
    title: '打开站点',
    group: 'operations',
    keywords: ['site'],
    hint: 'https://api.test',
    panel: {
      heading: '打开站点',
      summary: 'Acme API 的对外入口',
      facts: [
        { label: '地址', value: 'https://api.test', mono: true },
        { label: '分组', value: 'Developer' },
      ],
      note: '确认后在新标签页打开。',
      confirmLabel: '在新标签页打开',
    },
    run: () => {
      log.push('site')
    },
  },
  {
    id: 'story-scan',
    title: '立即扫描',
    group: 'operations',
    keywords: ['scan'],
    hint: '开始扫描',
    run: () => {
      log.push('scan')
    },
  },
  {
    id: 'story-update-all',
    title: '更新全部',
    group: 'operations',
    keywords: ['update'],
    hint: '确认更新',
    run: () => {
      log.push('update-all')
    },
  },
  {
    // A real site URL runs past the row: the tail has to cut itself instead of
    // squeezing the title to zero width, which is what the route paths did.
    id: 'story-long-hint',
    title: '打开长链接',
    group: 'operations',
    keywords: ['long', 'site'],
    hint: `https://acme-${'x'.repeat(90)}.example.test/healthz?probe=1`,
    run: () => {
      log.push('long-hint')
    },
  },
  {
    // The router's own shape for a service section. The row must not print it:
    // it is internal navigation, and it is wider than the title it replaces.
    id: 'story-route-hint',
    title: '版本与更新',
    group: 'page',
    keywords: ['route'],
    hint: '/services/stk_01M8VW2KSCCTFWS4RM4T67P0Z4/svc_01M9DTMXB0W43Z4BZBA8PA4WPV/versions',
    run: () => {
      log.push('route-hint')
    },
  },
  {
    id: 'story-long-reason',
    title: '删除跟踪仓库',
    group: 'operations',
    keywords: ['reason'],
    disabled: true,
    disabledReason: '该服务使用自我升级入口，请改用「升级 Dockrev」，普通更新与回滚不会出现在这里。',
    run: () => {
      log.push('long-reason')
    },
  },
]

// Interleaved on purpose: grouping lays the rows out by group, so the item order
// and the rendered order disagree and a "down" step can move up the screen.
const manyCommands = (): CommandItem[] => {
  const groups = ['catalog', 'operations', 'navigate'] as const
  return Array.from({ length: 36 }, (_, index) => ({
    id: `story-row-${index + 1}`,
    title: `动作 ${String(index + 1).padStart(2, '0')}`,
    group: groups[index % groups.length],
    run: () => undefined,
  }))
}

let storyLog: string[] = []

function PaletteHarness(props: { log: string[] }) {
  const commands = useMemo<CommandItem[]>(() => storyCommands(props.log), [props.log])
  useRegisterCommands('command-palette-story', commands)
  useCommandHotkey()

  return (
    <div style={{ display: 'flex', gap: 8, padding: 24 }}>
      <CommandPaletteTrigger />
      <CommandPalette />
    </div>
  )
}

// A page re-registers its commands when its data arrives, which reorders the
// list under an open panel. The seam lets the story do that without a button the
// dialog's focus trap would put out of reach.
const reorderOnce: { current: (() => void) | null } = { current: null }

function reorderCommands(view: number, log: string[]): CommandItem[] {
  const base = storyCommands(log)
  if (view === 0) return base
  const inserted: CommandItem = {
    id: `story-inserted-${String(view)}`,
    title: '插入的行',
    group: 'operations',
    // It carries a panel of its own: index-bound state would show this heading
    // and confirm this action while the operator asked for the row below it.
    panel: {
      heading: '插入的行',
      summary: '页面重新注册命令时插到前面的一行',
      facts: [{ label: '来源', value: 'story' }],
      confirmLabel: '执行插入的行',
    },
    run: () => {
      log.push('inserted')
    },
  }
  return [base[0], inserted, ...base.slice(1)]
}

function ReorderHarness(props: { log: string[] }) {
  const [view, setView] = useState(0)
  const commands = useMemo<CommandItem[]>(() => reorderCommands(view, props.log), [view, props.log])
  useRegisterCommands('command-palette-story', commands)
  useCommandHotkey()
  useEffect(() => {
    reorderOnce.current = () => {
      setView((previous) => previous + 1)
    }
    return () => {
      reorderOnce.current = null
    }
  }, [])

  return (
    <div style={{ display: 'flex', gap: 8, padding: 24 }}>
      <CommandPaletteTrigger />
      <CommandPalette />
    </div>
  )
}

function StaticOpenPalette(props: { log: string[] }) {
  const commands = useMemo<CommandItem[]>(() => storyCommands(props.log), [props.log])
  useRegisterCommands('command-palette-open-story', commands)
  useEffect(() => {
    openCommandPalette()
    return () => closeCommandPalette()
  }, [])

  return (
    <div style={{ display: 'flex', gap: 8, padding: 24 }}>
      <CommandPaletteTrigger />
      <CommandPalette />
    </div>
  )
}

function LongListHarness() {
  const commands = useMemo<CommandItem[]>(() => manyCommands(), [])
  useRegisterCommands('command-palette-scroll-story', commands)
  useCommandHotkey()

  return (
    <div style={{ display: 'flex', gap: 8, padding: 24 }}>
      <CommandPaletteTrigger />
      <CommandPalette />
    </div>
  )
}

// A story's play can run more than once and the open state lives in a module
// store, so opening starts from a known state instead of toggling it. The click
// handler only schedules the render, so the dialog is not in the DOM yet when
// .click() returns.
async function openPalette(canvasElement: HTMLElement): Promise<HTMLInputElement> {
  const doc = canvasElement.ownerDocument
  closeCommandPalette()
  await sleep(30)
  const trigger = canvasElement.querySelector<HTMLButtonElement>('[data-command-palette-trigger]')
  expectStory(trigger, 'expected the palette trigger to render')
  trigger.click()
  await sleep(60)
  const input = doc.querySelector<HTMLInputElement>('#command-palette-input')
  expectStory(input, 'expected the palette search input to mount')
  return input
}

const meta: Meta<typeof CommandPalette> = {
  title: 'Components/CommandPalette',
  component: CommandPalette,
  tags: ['autodocs'],
  parameters: { layout: 'centered' },
}

export default meta

type Story = StoryObj<typeof CommandPalette>

export const Interaction: Story = {
  render: () => {
    storyLog = []
    return <PaletteHarness log={storyLog} />
  },
  play: async ({ canvasElement }) => {
    const doc = canvasElement.ownerDocument
    // The log and the open state are shared with every earlier run of this
    // play, so a repeat has to start where the first run did.
    storyLog.length = 0
    closeCommandPalette()
    await sleep(30)

    doc.defaultView?.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))
    await sleep(140)
    expectStory(doc.querySelector('[data-command-palette]'), 'expected the keyboard shortcut to open the palette')
    doc.defaultView?.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))
    await sleep(140)
    expectStory(!doc.querySelector('[data-command-palette]'), 'expected the keyboard shortcut to close the palette again')

    const input = await openPalette(canvasElement)
    await sleep(140)
    expectStory(doc.activeElement === input, 'expected the search input to own focus on open')
    expectStory(
      doc.querySelector('[data-command-palette]')?.getAttribute('data-command-scope') === null,
      'expected the palette to open at the root list',
    )

    const entry = optionsIn(doc).find((option) => option.textContent?.includes('Postgres'))
    expectStory(entry, 'expected the service entry to be searchable at the root')
    expectStory(
      entry.getAttribute('aria-disabled') === null,
      'expected a folder to be chooseable even when its actions include disabled ones',
    )

    // Widths are compared as a share of the row so the check does not depend on
    // the canvas size. The tail used to take 89% of the row and leave the title
    // at 1.4%; a title that keeps a third of the row is the readable state.
    const titleShare = (row: HTMLElement): number => {
      const title = row.querySelector<HTMLElement>('.flex-1')
      expectStory(title, 'expected every row to render a title')
      return title.getBoundingClientRect().width / row.getBoundingClientRect().width
    }

    const longRow = optionsIn(doc).find((option) => option.textContent?.includes('打开长链接'))
    expectStory(longRow, 'expected the long-hint row at the root')
    expectStory(titleShare(longRow) > 0.28, 'expected a long row hint to leave the title its width')

    const routeRow = optionsIn(doc).find((option) => option.textContent?.includes('版本与更新'))
    expectStory(routeRow, 'expected the route-hint row at the root')
    expectStory(
      routeRow.querySelector('span.font-mono') === null,
      'expected the palette to hide an app route instead of printing it',
    )
    expectStory(titleShare(routeRow) > 0.5, 'expected the route-hint row to keep its whole title width')

    const reasonRow = optionsIn(doc).find((option) => option.textContent?.includes('删除跟踪仓库'))
    expectStory(reasonRow, 'expected the long-reason row at the root')
    expectStory(
      reasonRow.getAttribute('aria-disabled') === 'true',
      'expected the long-reason row to stay disabled',
    )
    expectStory(titleShare(reasonRow) > 0.28, 'expected a long disabled reason to leave the title its width')

    setInputValue(input, 'zzzz')
    await sleep(140)
    expectStory(
      doc.querySelector('#command-palette-list')?.textContent?.includes('没有匹配的命令') === true,
      'expected an unmatched query to show the empty state',
    )

    setInputValue(input, '更新')
    await sleep(140)
    const update = optionsIn(doc).find((option) => option.textContent?.includes('更新全部'))
    expectStory(update, 'expected the update command to match the query')
    // Which row wins is the ranker's business, and a fixture can join the match
    // set at any time. What has to hold is that the cursor lands on the first
    // enabled row, not on a label a fixture happens to share.
    const firstEnabled = optionsIn(doc).find((option) => option.getAttribute('aria-disabled') !== 'true')
    expectStory(firstEnabled, 'expected the query to match at least one enabled row')
    expectStory(
      firstEnabled.getAttribute('aria-selected') === 'true',
      'expected the first enabled match to be selected',
    )

    update.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    await sleep(180)
    expectStory(!doc.querySelector('[data-command-palette]'), 'expected running a command to close the palette')
    const runs = [...storyLog]
    expectStory(runs.length === 1 && runs[0] === 'update-all', 'expected the chosen command to run exactly once')
  },
}

export const DrillDown: Story = {
  render: () => {
    storyLog = []
    return <PaletteHarness log={storyLog} />
  },
  play: async ({ canvasElement }) => {
    const doc = canvasElement.ownerDocument
    storyLog.length = 0
    const input = await openPalette(canvasElement)
    await sleep(140)

    setInputValue(input, 'postgres')
    await sleep(140)
    const entry = optionsIn(doc).find((option) => option.textContent?.includes('Postgres'))
    expectStory(entry, 'expected the service entry to match the query')
    expectStory(
      entry.querySelector('svg') !== null,
      'expected a folder row to carry the expand affordance',
    )

    entry.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    await sleep(160)

    const dialog = doc.querySelector<HTMLElement>('[data-command-palette]')
    expectStory(dialog, 'expected the palette to stay open when drilling into a folder')
    expectStory(
      dialog.getAttribute('data-command-scope') === 'story-postgres',
      'expected the scope to be the chosen service',
    )
    expectStory(input.value === '', 'expected drilling in to clear the query')
    expectStory(
      doc.querySelector('#command-palette-list')?.getAttribute('aria-label') === '「Postgres」的操作',
      'expected the list to be labelled with the drilled-in target',
    )

    const actions = optionTexts(doc)
    expectStory(
      actions.some((text) => text.includes('打开服务详情')),
      'expected the second level to list the service actions',
    )
    expectStory(
      !actions.some((text) => text.includes('立即扫描')),
      'expected the second level to replace the first level rather than append to it',
    )
    expectStory(
      doc.querySelectorAll('#command-palette-list [role="group"]').length === 0,
      'expected a drilled-in level to render flat, so the folder owns the row order',
    )
    expectStory(
      actions[0]?.startsWith('打开站点') === true &&
        actions[1]?.startsWith('打开服务详情') &&
        actions[2]?.startsWith('日志'),
      'expected the drilled-in level to keep the folder order instead of regrouping by group id',
    )
    expectStory(storyLog.length === 0, 'expected drilling in not to run anything')

    const disabled = optionsIn(doc).find((option) => option.textContent?.includes('打开站点'))
    expectStory(
      disabled?.textContent?.includes('此服务没有配置首页地址') === true,
      'expected the second level to show why an action is unavailable',
    )

    pressKey(input, 'Escape')
    await sleep(160)
    const backAtRoot = doc.querySelector<HTMLElement>('[data-command-palette]')
    expectStory(backAtRoot, 'expected Escape to return one level instead of closing the palette')
    expectStory(
      backAtRoot.getAttribute('data-command-scope') === null,
      'expected Escape to restore the root list',
    )
    expectStory(
      doc.querySelector<HTMLInputElement>('#command-palette-input')?.value === 'postgres',
      'expected Escape to restore the query that opened the scope',
    )

    setInputValue(input, '')
    await sleep(100)
    expectStory(
      optionTexts(doc).some((text) => text.includes('立即扫描')),
      'expected the root list again after going back',
    )
  },
}

export const Panel: Story = {
  render: () => {
    storyLog = []
    return <PaletteHarness log={storyLog} />
  },
  play: async ({ canvasElement }) => {
    const doc = canvasElement.ownerDocument
    storyLog.length = 0
    const input = await openPalette(canvasElement)
    await sleep(140)

    setInputValue(input, '打开站点')
    await sleep(140)
    const row = optionsIn(doc).find((option) => option.textContent?.includes('打开站点'))
    expectStory(row, 'expected the panel row to match the query')

    row.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    await sleep(180)

    const panel = doc.querySelector<HTMLElement>('[data-command-palette-panel]')
    expectStory(panel, 'expected choosing a row with a panel to open it instead of running')
    expectStory(storyLog.length === 0, 'expected opening the panel not to run the command')
    expectStory(
      panel.textContent?.includes('https://api.test') === true,
      'expected the panel to show the action facts',
    )
    const dialog = doc.querySelector<HTMLElement>('[data-command-palette]')
    expectStory(dialog, 'expected the palette dialog')
    expectStory(
      dialog.getAttribute('data-command-panel') === 'open',
      'expected the dialog to report the open panel',
    )
    const view = doc.defaultView
    const narrow = view?.matchMedia('(max-width: 960px)').matches === true
    const padding = Number.parseFloat(view?.getComputedStyle(dialog).paddingRight ?? '0')
    const panelRect = panel.getBoundingClientRect()
    expectStory(
      narrow
        ? // `inset: 0` fills the padding box; the dialog's own width includes
          // its border, so compare against clientWidth.
          padding === 0 && Math.abs(panelRect.width - dialog.clientWidth) < 1
        : Math.abs(panelRect.width - padding) < 1,
      'expected the panel to cover the list on narrow viewports and squeeze it on wide ones',
    )

    pressKey(input, 'Escape')
    await sleep(180)
    expectStory(
      !doc.querySelector('[data-command-palette-panel]'),
      'expected Escape to close the panel before the palette',
    )
    expectStory(doc.querySelector('[data-command-palette]'), 'expected the palette to stay open')

    const again = optionsIn(doc).find((option) => option.textContent?.includes('打开站点'))
    expectStory(again, 'expected the row to stay listed after closing the panel')
    again.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
    await sleep(180)
    expectStory(
      doc.querySelector('[data-command-palette-panel]'),
      'expected a right click to open the panel as well',
    )

    pressKey(input, 'Enter')
    await sleep(220)
    const runs = [...storyLog]
    expectStory(
      runs.length === 1 && runs[0] === 'site',
      'expected Enter inside the panel to run the row exactly once',
    )
    expectStory(!doc.querySelector('[data-command-palette]'), 'expected running from the panel to close the palette')
  },
}

export const PanelReorder: Story = {
  render: () => {
    storyLog = []
    return <ReorderHarness log={storyLog} />
  },
  play: async ({ canvasElement }) => {
    const doc = canvasElement.ownerDocument
    storyLog.length = 0
    await openPalette(canvasElement)
    await sleep(140)

    const row = optionsIn(doc).find((option) => option.textContent?.includes('https://api.test'))
    expectStory(row, 'expected the panel row in the root list')
    row.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    await sleep(180)
    expectStory(doc.querySelector('[data-command-palette-panel]'), 'expected the panel to open')

    // The page re-registers its commands with a row ahead of the panel's owner,
    // so the index that used to name this command now names another one.
    const reorder = reorderOnce.current
    expectStory(reorder, 'expected the harness to expose the reorder seam')
    reorder()
    await sleep(180)

    expectStory(
      !doc.querySelector('[data-command-palette-panel]'),
      'expected a reordered list to close the panel instead of rebinding it to another command',
    )
    const dialog = doc.querySelector<HTMLElement>('[data-command-palette]')
    expectStory(
      dialog?.getAttribute('data-command-panel') !== 'open',
      'expected the dialog to stop reporting an open panel',
    )
    expectStory(storyLog.length === 0, 'expected the reorder to run nothing')
    expectStory(doc.querySelector('[data-command-palette]'), 'expected the palette to stay open')
  },
}

export const Scroll: Story = {
  render: () => <LongListHarness />,
  play: async ({ canvasElement }) => {
    const doc = canvasElement.ownerDocument
    const input = await openPalette(canvasElement)
    await sleep(160)

    const list = doc.querySelector<HTMLElement>('#command-palette-list')
    expectStory(list, 'expected the list to mount')
    expectStory(
      list.scrollHeight > list.clientHeight,
      'expected the fixture to overflow the list viewport',
    )

    // Rendered order, not item order: a grouped root list does not lay rows out
    // in the same sequence the command array uses.
    const rendered = () => optionsIn(doc)
    const clipped = (row: HTMLElement) => {
      const rowRect = row.getBoundingClientRect()
      const listRect = list.getBoundingClientRect()
      return rowRect.top < listRect.top - 1 || rowRect.bottom > listRect.bottom + 1
    }
    const cursor = () => {
      const position = rendered().findIndex((option) => option.getAttribute('aria-selected') === 'true')
      expectStory(position >= 0, 'expected exactly one selected row')
      return position
    }
    // Walk step by step: each move must leave the cursor and the two rows it is
    // heading towards on screen, whatever the grouping did to their order.
    const walk = async (key: string, moves: number) => {
      let previous = cursor()
      for (let step = 0; step < moves; step += 1) {
        pressKey(input, key)
        await sleep(40)
        const at = cursor()
        const direction: 1 | -1 = at >= previous ? 1 : -1
        const label = `${key} ${step + 1}`
        expectStory(
          at === previous + direction,
          `expected ${label} to move one rendered row, ${previous} → ${at}`,
        )
        previous = at
        const rows = rendered()
        expectStory(!clipped(rows[at]), `expected the cursor row inside the viewport after ${label}`)
        const ahead = rows[at + direction]
        if (ahead) expectStory(!clipped(ahead), `expected the row ahead visible after ${label}`)
        const second = rows[at + 2 * direction]
        if (second) expectStory(!clipped(second), `expected the second row ahead visible after ${label}`)
      }
    }


    await walk('ArrowDown', 9)
    expectStory(list.scrollTop > 0, 'expected the list to follow the cursor')
    await walk('ArrowUp', 6)

    // Two keys inside one frame: auto-repeat can outrun a render, so the step has
    // to be taken from the previous cursor instead of this render's.
    const before = cursor()
    pressKey(input, 'ArrowDown')
    pressKey(input, 'ArrowDown')
    await sleep(80)
    expectStory(
      cursor() === before + 2,
      `expected two rapid presses to move two rows, ${before} → ${cursor()}`,
    )
  },
}

export const Open: Story = {
  render: () => {
    storyLog = []
    return <StaticOpenPalette log={storyLog} />
  },
}
