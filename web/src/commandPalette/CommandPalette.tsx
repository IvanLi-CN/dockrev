import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, PanelRight, Search, X } from 'lucide-react'

import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { useBaseCommands } from './baseCommands'
import { useCatalogCommands } from './catalogCommands'
import { edgeRenderedIndex, filterCommands, nextRenderedIndex } from './match'
import { rowTail } from './rowTail'
import {
  closeCommandPalette,
  toggleCommandPalette,
  useCommandPaletteOpen,
  useCommandQueryProviders,
  useCommands,
  useRegisterCommands,
} from './registry'
import {
  COMMAND_GROUP_LABEL,
  COMMAND_GROUP_ORDER,
  type CommandFolder,
  type CommandGroupId,
  type CommandItem,
} from './types'
import type { Route } from '../routes'

type OptionRow = { item: CommandItem; index: number }
type GroupBlock = { id: CommandGroupId; label: string; options: OptionRow[] }

/** One drilled-in level: the folder that owns it plus the query it was left with. */
type ScopeEntry = { folder: CommandFolder; query: string }

function optionElementId(index: number): string {
  return `command-palette-option-${index}`
}

/**
 * Reveals the cursor row plus the two rows it is heading towards. Scrolling only
 * the cursor row would stop it flush with the edge, so the far row is revealed
 * first; the last call wins when the band is taller than the viewport, which
 * keeps the cursor visible and drops the look-ahead.
 */
function scrollRowsIntoView(rows: readonly HTMLElement[], position: number, direction: 1 | -1) {
  const lookahead = rows[position + 2 * direction] ?? rows[position + direction]
  lookahead?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  rows[position].scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

function buildGroups(visible: readonly CommandItem[]): GroupBlock[] {
  const blocks = new Map<CommandGroupId, GroupBlock>()
  visible.forEach((item, index) => {
    const existing = blocks.get(item.group)
    if (existing) {
      existing.options.push({ item, index })
      return
    }
    blocks.set(item.group, {
      id: item.group,
      label: COMMAND_GROUP_LABEL[item.group],
      options: [{ item, index }],
    })
  })
  const ordered: GroupBlock[] = []
  for (const groupId of COMMAND_GROUP_ORDER) {
    const block = blocks.get(groupId)
    if (block) ordered.push(block)
  }
  return ordered
}

function readShortcutLabel(): string {
  if (typeof navigator === 'undefined') return 'Ctrl K'
  return /mac|iphone|ipad/i.test(navigator.userAgent) ? '⌘K' : 'Ctrl K'
}

function isThenable(value: unknown): value is Promise<unknown> {
  return typeof (value as Promise<unknown> | null)?.then === 'function'
}

function errorMessage(value: unknown): string {
  return value instanceof Error ? value.message : String(value)
}

export function CommandPaletteTrigger(props: {
  compact?: boolean
  className?: string
  label?: string
}) {
  const label = readShortcutLabel()
  return (
    <button
      type="button"
      aria-label="打开命令面板"
      title={`命令面板（${label}）`}
      data-command-palette-trigger=""
      data-compact={props.compact ? 'true' : undefined}
      className={cn('commandPaletteTrigger', props.className)}
      onClick={(event) => {
        // Safari does not focus a button on click, and the dialog reads the
        // opener from the focused element so it can hand focus back on close.
        event.currentTarget.focus()
        toggleCommandPalette()
      }}
    >
      <Search aria-hidden="true" />
      {props.compact ? null : (
        <>
          <span className="whitespace-nowrap">{props.label ?? '搜索或运行命令'}</span>
          <kbd>{label}</kbd>
        </>
      )}
    </button>
  )
}

export function useCommandHotkey() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return
      // Holding the shortcut repeats the event and toggles the palette at the
      // repeat rate; only the first press counts.
      if (event.repeat) return
      if (event.key.toLowerCase() !== 'k') return
      event.preventDefault()
      toggleCommandPalette()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}

function CommandOption(props: {
  row: OptionRow
  active: boolean
  busy: boolean
  onActivate: () => void
  onRun: () => void
  onEnterPanel: () => void
}) {
  const { item, index } = props.row
  const Icon = item.icon
  const tail = rowTail(item)
  return (
    <div
      id={optionElementId(index)}
      role="option"
      aria-selected={props.active}
      aria-disabled={item.disabled || undefined}
      aria-busy={props.busy || undefined}
      tabIndex={-1}
      className={cn(
        'flex cursor-default items-center gap-2.5 rounded-md px-2.5 py-2 text-sm',
        props.active && !item.disabled ? 'bg-accent text-accent-foreground' : null,
        item.disabled ? 'cursor-not-allowed opacity-55' : null,
        props.busy ? 'opacity-70' : null,
      )}
      onMouseMove={props.onActivate}
      onMouseDown={(event) => {
        // Only the primary button activates; a right click on a row without a
        // panel must not run it, and the panel gesture has its own handler.
        if (event.button !== 0) return
        event.preventDefault()
        props.onRun()
      }}
      onContextMenu={(event) => {
        // A disabled row owns a panel it cannot act on, so its context menu stays
        // the browser's instead of being swallowed by a no-op.
        if (!item.panel || item.disabled) return
        event.preventDefault()
        props.onEnterPanel()
      }}
    >
      {Icon ? (
        <Icon aria-hidden="true" className="size-4 shrink-0" />
      ) : (
        <span aria-hidden="true" className="size-4 shrink-0" />
      )}
      <span className="min-w-0 flex-1 truncate">{item.title}</span>
      {/* The tail shrinks and truncates itself: a long URL or reason must cut at
          its own cap, never crowd out the title, which is the only thing that
          says what the row does. */}
      {tail ? (
        <span
          className={cn(
            'min-w-0 shrink truncate text-muted-foreground',
            item.disabled ? 'max-w-[55%] text-xs' : 'max-w-[50%] font-mono text-[11px]',
          )}
        >
          {tail}
        </span>
      ) : null}
      {item.children ? (
        <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
      ) : item.panel ? (
        <PanelRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
      ) : null}
    </div>
  )
}

function CommandPaletteDialog() {
  const commands = useCommands()
  const queryProviders = useCommandQueryProviders()
  const [query, setQuery] = useState('')
  // Unset until it is placed: the root list is drawn by group, so index 0 is the
  // first command a surface *registered* -- which sits in a different block from
  // the top row. -1 means "whatever the first row on screen turns out to be".
  const [activeIndex, setActiveIndex] = useState(-1)
  const [trail, setTrail] = useState<readonly ScopeEntry[]>([])
  const [busyId, setBusyId] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  // Which command owns the open panel, by id and not by row position: the list
  // can reorder under an open panel (a page re-registers, the catalog lands), and
  // an index would then describe a different command while Enter still confirms.
  const [panelId, setPanelId] = useState<string | null>(null)
  // Radix restores focus to a trigger on close and this dialog has none: the
  // opener is whatever held focus when it opened, a topbar button or the page.
  // Capture it before the search field takes the caret.
  const openerRef = useRef<HTMLElement | null>(
    typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  )
  const listRef = useRef<HTMLDivElement | null>(null)
  const cursorRef = useRef(0)
  // Mouse clicks land on a row that is already on screen, so following them
  // would drag the list out from under the pointer.
  const keyboardMoveRef = useRef(false)

  const scope = trail.length > 0 ? trail[trail.length - 1] : null
  const scopeItems = useMemo(() => (scope ? scope.folder.children() : null), [scope])

  const trimmedQuery = query.trim()
  const visible = useMemo(() => {
    if (scopeItems) {
      return trimmedQuery ? filterCommands(scopeItems, trimmedQuery) : [...scopeItems]
    }
    const dynamic = trimmedQuery ? queryProviders.flatMap((provider) => provider(trimmedQuery)) : []
    const all = dynamic.length === 0 ? commands : [...dynamic, ...commands]
    return trimmedQuery ? filterCommands(all, trimmedQuery) : [...all]
  }, [commands, queryProviders, scopeItems, trimmedQuery])

  const groups = useMemo(() => buildGroups(visible), [visible])
  const showHeadings = trimmedQuery.length === 0
  // Movement follows the order the rows are drawn in: grouped blocks at the root,
  // the folder's own sequence once drilled in.
  const renderOrder = useMemo(
    () =>
      scope
        ? visible.map((_, index) => index)
        : groups.flatMap((group) => group.options.map((option) => option.index)),
    [groups, scope, visible],
  )
  // Derived rather than stored: the selection stays on an enabled row even when
  // the result list changes under it, without a state-updating effect.
  const selectable = (index: number) => {
    const current = visible[index]
    return current && !current.disabled ? index : edgeRenderedIndex(visible, renderOrder, 'first')
  }
  const selectedIndex = visible.length === 0 ? 0 : selectable(activeIndex)
  const activeItem = visible[selectedIndex]
  // The panel binds to its command, not to a row position: if the list reorders
  // under it (a page re-registers, the catalog lands) it closes instead of
  // showing another command's details under the same Enter.
  const activePanel = panelId !== null && activeItem?.id === panelId ? activeItem.panel : undefined

  // Keyboard movement has to reveal what comes next, not just the row it lands
  // on; the direction decides whether that look-ahead goes below or above.
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list || visible.length === 0) return
    const fromKeyboard = keyboardMoveRef.current
    keyboardMoveRef.current = false
    // Grouping reorders rows against the command list, so the movement direction
    // comes from where the cursor sits on screen, not from the item index: a
    // "down" step can move up the list when it crosses a group boundary.
    const rows = Array.from(list.querySelectorAll<HTMLElement>('[role="option"]'))
    const position = rows.findIndex((option) => option.id === optionElementId(selectedIndex))
    if (position < 0) return
    if (!fromKeyboard) {
      // Keep the baseline current for the next keypress: a mouse move or a
      // list that grew must not make the following arrow look like a step
      // downwards and reveal the wrong side.
      cursorRef.current = position
      // A list can grow above the cursor (the catalog lands after its first
      // fetch), and a row nobody can see is a row nobody can reach.
      const listRect = list.getBoundingClientRect()
      const rowRect = rows[position].getBoundingClientRect()
      if (rowRect.top < listRect.top - 1 || rowRect.bottom > listRect.bottom + 1) {
        rows[position].scrollIntoView({ block: 'nearest' })
      }
      return
    }
    const direction: 1 | -1 = position >= cursorRef.current ? 1 : -1
    cursorRef.current = position
    scrollRowsIntoView(rows, position, direction)
  }, [selectedIndex, visible])

  const reset = () => {
    setQuery('')
    setTrail([])
    setFailure(null)
    setPanelId(null)
  }

  const push = (folder: CommandFolder) => {
    setTrail([...trail, { folder, query }])
    setQuery('')
    setActiveIndex(-1)
    setFailure(null)
    setPanelId(null)
    // The replaced list is unrelated to the old scroll offset; keep its head.
    if (listRef.current) listRef.current.scrollTop = 0
    cursorRef.current = 0
  }

  const pop = () => {
    if (trail.length === 0) return
    setQuery(trail[trail.length - 1].query)
    setTrail(trail.slice(0, -1))
    setActiveIndex(-1)
    setFailure(null)
    setPanelId(null)
    if (listRef.current) listRef.current.scrollTop = 0
    cursorRef.current = 0
    // The 返回 button that triggers this unmounts on the root level, so the
    // caret would land on body with every key but Escape and the hotkey dead.
    const input = document.getElementById('command-palette-input')
    if (input instanceof HTMLInputElement) input.focus()
  }

  const runAt = (index: number) => {
    const item = visible[index]
    if (!item || item.disabled || busyId) return
    if (item.children) {
      push(item)
      return
    }
    let result: void | Promise<void>
    try {
      result = item.run()
    } catch (value) {
      setFailure(errorMessage(value))
      return
    }
    if (!isThenable(result)) {
      closeCommandPalette()
      reset()
      return
    }
    // Commands that talk to the API keep the palette open until they settle, so
    // a rejected guard (no candidate, no rollback target) can be shown in place.
    setBusyId(item.id)
    setFailure(null)
    void result.then(
      () => {
        closeCommandPalette()
        reset()
      },
      (value: unknown) => {
        setBusyId(null)
        setFailure(errorMessage(value))
      },
    )
  }

  const moveBy = (delta: 1 | -1) => {
    keyboardMoveRef.current = true
    // A panel belongs to the row it was opened on: leaving closes it for good,
    // so walking back must not resurrect it.
    setPanelId(null)
    // Relative to the previous cursor, not to this render's: holding the key can
    // deliver two events before React commits, and a stale base would swallow one.
    setActiveIndex((previous) => nextRenderedIndex(visible, renderOrder, selectable(previous), delta))
  }

  const activate = (index: number) => {
    const item = visible[index]
    if (!item || item.disabled || busyId) return
    if (item.panel) {
      // The panel is the confirmation step, so opening it is the first Enter.
      // The panel belongs to the cursor row, so a click on another row moves the
      // cursor first; a stationary pointer never sends a hover.
      setActiveIndex(index)
      setPanelId(item.id)
      return
    }
    runAt(index)
  }

  const renderRow = (row: OptionRow) => (
    <CommandOption
      key={row.item.id}
      active={row.index === selectedIndex}
      busy={busyId === row.item.id}
      row={row}
      onActivate={() => {
        // A disabled row cannot hold the cursor, so hovering one must not
        // teleport the selection to the first row.
        if (row.item.disabled) return
        setActiveIndex(row.index)
        if (panelId !== null && row.item.id !== panelId) setPanelId(null)
      }}
      onRun={() => activate(row.index)}
      onEnterPanel={() => {
        setActiveIndex(row.index)
        setPanelId(row.item.id)
      }}
    />
  )

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    // Enter commits an IME candidate; that keydown must not run a row.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (activePanel && event.key === 'Enter') {
      event.preventDefault()
      runAt(selectedIndex)
      return
    }
    if (activePanel && event.key === 'ArrowLeft') {
      event.preventDefault()
      setPanelId(null)
      return
    }
    if (scope && (event.key === 'ArrowLeft' || (event.key === 'Backspace' && query === ''))) {
      event.preventDefault()
      pop()
      return
    }
    if (event.key === 'ArrowRight') {
      const item = visible[selectedIndex]
      if (item?.children) {
        event.preventDefault()
        push(item)
      } else if (item?.panel && !item.disabled) {
        // A disabled row cannot run, so opening its confirmation would only
        // offer a button that refuses every press.
        event.preventDefault()
        setPanelId(item.id)
      }
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      moveBy(1)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      moveBy(-1)
      return
    }
    if (event.key === 'Home') {
      event.preventDefault()
      keyboardMoveRef.current = true
      setPanelId(null)
      setActiveIndex(edgeRenderedIndex(visible, renderOrder, 'first'))
      return
    }
    if (event.key === 'End') {
      event.preventDefault()
      keyboardMoveRef.current = true
      setPanelId(null)
      setActiveIndex(edgeRenderedIndex(visible, renderOrder, 'last'))
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      activate(selectedIndex)
    }
  }

  return (
    <DialogContent
      aria-describedby={undefined}
      // No positioning utility here: the dialog's own `fixed` centers it and is
      // the containing block for the absolutely positioned side panel. The width
      // the panel needs lives in App.css, where the mobile breakpoint swaps the
      // squeezed list for an overlay.
      className="commandPalette flex w-[min(94vw,38rem)] max-w-[38rem] flex-col gap-0 overflow-hidden rounded-xl border border-border bg-card p-0 text-card-foreground shadow-2xl"
      data-command-palette=""
      data-command-panel={activePanel ? 'open' : undefined}
      data-command-scope={scope ? scope.folder.id : undefined}
      onCloseAutoFocus={(event) => {
        // Otherwise the caret lands on <body> and the next Tab starts at the top
        // of the document instead of continuing where the operator was.
        event.preventDefault()
        openerRef.current?.focus()
      }}
      onEscapeKeyDown={(event) => {
        // Radix listens for Escape on the document in the capture phase, so the
        // dialog would close before the input sees the key. Each layer is decided
        // here: the side panel first, then one level, then the dialog itself.
        if (activePanel) {
          event.preventDefault()
          setPanelId(null)
          // The panel held the caret; hand it back so the keys keep working.
          const input = document.getElementById('command-palette-input')
          if (input instanceof HTMLInputElement) input.focus()
          return
        }
        if (trail.length === 0) return
        event.preventDefault()
        pop()
      }}
      onOpenAutoFocus={(event) => {
        event.preventDefault()
        const input = document.getElementById('command-palette-input')
        if (input instanceof HTMLInputElement) input.focus()
      }}
    >
      <DialogTitle className="sr-only">命令面板</DialogTitle>
      <div className="flex items-center gap-2.5 border-b border-border px-3">
        <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <input
          id="command-palette-input"
          aria-activedescendant={activeItem ? optionElementId(selectedIndex) : undefined}
          aria-autocomplete="list"
          aria-controls="command-palette-list"
          aria-expanded
          aria-label="命令面板搜索"
          autoComplete="off"
          autoFocus
          className="h-12 w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          placeholder={scope ? `筛选「${scope.folder.title}」的操作` : '搜索服务、页面，或运行命令'}
          role="combobox"
          spellCheck={false}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setActiveIndex(-1)
            setPanelId(null)
          }}
          onKeyDown={onKeyDown}
        />
        <kbd className="shrink-0 rounded border border-border px-1 font-mono text-[10px] leading-4 text-muted-foreground">
          {scope ? 'Esc 返回' : 'Esc'}
        </kbd>
      </div>
      {trail.length > 0 ? (
        <div className="flex items-center gap-2 border-b border-border px-2 py-1.5 text-[11px] text-muted-foreground">
          <button
            type="button"
            className="inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={pop}
          >
            <ChevronLeft aria-hidden="true" className="size-3.5" />
            返回
          </button>
          <span className="min-w-0 truncate">{trail.map((entry) => entry.folder.title).join(' › ')}</span>
        </div>
      ) : null}
      <div
        id="command-palette-list"
        role="listbox"
        aria-label={scope ? `「${scope.folder.title}」的操作` : '命令结果'}
        className="max-h-[min(58vh,24rem)] overflow-y-auto p-1.5 [scroll-padding-block:8px]"
        ref={listRef}
      >
        {visible.length === 0 ? (
          <div className="px-2.5 py-6 text-center text-sm text-muted-foreground">
            {scope ? '该对象没有匹配的操作' : '没有匹配的命令'}
          </div>
        ) : scope ? (
          // A drilled-in level keeps the folder's own order: grouping would
          // reorder rows by group id and break the one row position per action
          // that the catalog guarantees across services.
          visible.map((item, index) => renderRow({ item, index }))
        ) : (
          groups.map((group) => (
            <div key={group.id} role="group" aria-label={group.label}>
              {showHeadings ? (
                <div className="px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {group.label}
                </div>
              ) : null}
              {group.options.map(renderRow)}
            </div>
          ))
        )}
      </div>
      <div
        aria-live="polite"
        className={cn(
          'flex items-center gap-3 border-t border-border px-3 py-2 text-[11px]',
          failure ? 'text-[color:var(--color-error)]' : 'text-muted-foreground',
        )}
      >
        {failure ? (
          <span className="min-w-0 truncate">{failure}</span>
        ) : activePanel ? (
          <span className="min-w-0 truncate">
            <kbd className="font-mono">↵</kbd> 执行 · <kbd className="font-mono">Esc</kbd> 关闭面板
          </span>
        ) : scope ? (
          <span className="min-w-0 truncate">
            <kbd className="font-mono">↑</kbd> <kbd className="font-mono">↓</kbd> 选择 · <kbd className="font-mono">↵</kbd> 执行 ·{' '}
            <kbd className="font-mono">←</kbd> 返回
          </span>
        ) : (
          <>
            <span>
              <kbd className="font-mono">↑</kbd> <kbd className="font-mono">↓</kbd> 选择
            </span>
            <span>
              <kbd className="font-mono">↵</kbd> 执行
            </span>
            <span>
              <kbd className="font-mono">→</kbd> 展开
            </span>
          </>
        )}
        <span className="ml-auto shrink-0">
          {busyId ? '执行中…' : `${visible.length} 项`}
        </span>
      </div>
      {activePanel ? (
        <aside
          aria-label={activePanel.heading}
          className="commandPalettePanel absolute inset-y-0 right-0 flex flex-col border-l border-border bg-card"
          data-command-palette-panel=""
        >
          <div className="flex items-start gap-2 border-b border-border px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">{activePanel.heading}</div>
              {activePanel.summary ? (
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{activePanel.summary}</p>
              ) : null}
            </div>
            <button
              type="button"
              aria-label="关闭面板"
              className="inline-flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => {
                setPanelId(null)
                // Overlay mode hides the search field, so closing has to hand the
                // caret back or the palette feels unresponsive.
                const input = document.getElementById('command-palette-input')
                if (input instanceof HTMLInputElement) input.focus()
              }}
            >
              <X aria-hidden="true" className="size-3.5" />
            </button>
          </div>
          <dl className="flex-1 space-y-2.5 overflow-y-auto px-3 py-3 text-xs">
            {(activePanel.facts ?? []).map((fact) => (
              <div key={fact.label}>
                <dt className="text-[11px] text-muted-foreground">{fact.label}</dt>
                <dd className={cn('mt-0.5 break-all', fact.mono ? 'font-mono' : null)}>{fact.value}</dd>
              </div>
            ))}
          </dl>
          {activePanel.note ? (
            <p className="border-t border-border px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
              {activePanel.note}
            </p>
          ) : null}
          <div className="flex items-center gap-2 border-t border-border px-3 py-2">
            <button
              type="button"
              data-command-panel-action=""
              className={cn('btn', activePanel.danger ? 'btnDanger' : 'btnPrimary')}
              onClick={() => runAt(selectedIndex)}
            >
              {busyId === activeItem?.id ? '执行中…' : (activePanel.confirmLabel ?? '执行')}
            </button>
            <span className="ml-auto text-[11px] text-muted-foreground">Esc 关闭面板</span>
          </div>
        </aside>
      ) : null}
    </DialogContent>
  )
}

export function CommandPalette() {
  const open = useCommandPaletteOpen()
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) closeCommandPalette()
      }}
    >
      {open ? <CommandPaletteDialog /> : null}
    </Dialog>
  )
}

/** Mounts the hotkey, the shell-owned commands, and the dialog itself. */
export function CommandPaletteHost(props: { route: Route }) {
  const commands = useBaseCommands(props.route)
  const catalog = useCatalogCommands()
  useRegisterCommands('app-shell', commands)
  useRegisterCommands('app-catalog', catalog)
  useCommandHotkey()
  return <CommandPalette />
}
