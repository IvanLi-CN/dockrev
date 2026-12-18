import type { LucideIcon } from 'lucide-react'

export type CommandGroupId =
  | 'search'
  | 'catalog'
  | 'public'
  | 'page'
  | 'operations'
  | 'navigate'
  | 'settings'
  | 'prefs'

/** One labelled row inside a side panel; `mono` renders refs and digests. */
export type CommandPanelFact = { label: string; value: string; mono?: boolean }

/**
 * A side panel shown next to the list for actions that have information or a
 * confirmation step. The list narrows while it is open; the row's own `run`
 * executes from the panel, so the panel is the confirmation surface.
 */
export type CommandPanel = {
  heading: string
  summary?: string
  facts?: readonly CommandPanelFact[]
  note?: string
  /** Label of the panel's primary button; defaults to 执行. */
  confirmLabel?: string
  danger?: boolean
}

type CommandBase = {
  /** Stable id; also used for the option element id. */
  id: string
  title: string
  group: CommandGroupId
  /** Extra search terms: route names, stack names, English aliases. */
  keywords?: string[]
  /**
   * Right-aligned short affordance: a site URL, a stack name, a count. Never a
   * route path: an app route is internal navigation with no reader value, and a
   * service route is two ULIDs long. `rowTail` drops one if a producer passes it.
   */
  hint?: string
  icon?: LucideIcon
  disabled?: boolean
  /** Shown in place of the hint; the palette never runs a disabled command. */
  disabledReason?: string
  /** Entered with → or a right click; its button runs the row. */
  panel?: CommandPanel
}

/** Choosing it runs the command and closes the palette. */
export type CommandAction = CommandBase & {
  run: () => void | Promise<void>
  children?: undefined
}

/** Choosing it replaces the result list with its children instead of running. */
export type CommandFolder = CommandBase & {
  children: () => readonly CommandItem[]
  run?: undefined
}

export type CommandItem = CommandAction | CommandFolder

/** Page-owned commands derived from the query, e.g. filtering the page list. */
export type CommandQueryProvider = (query: string) => CommandItem[]

export const COMMAND_GROUP_LABEL: Record<CommandGroupId, string> = {
  search: '筛选',
  catalog: '服务与堆栈',
  public: '公开导航',
  page: '当前页面',
  operations: '运维操作',
  navigate: '导航',
  settings: '设置',
  prefs: '偏好',
}

export const COMMAND_GROUP_ORDER: readonly CommandGroupId[] = [
  'search',
  'catalog',
  'public',
  'page',
  'operations',
  'navigate',
  'settings',
  'prefs',
]
