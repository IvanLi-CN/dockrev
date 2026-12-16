import {
  Activity,
  ArrowUpCircle,
  Boxes,
  Copy,
  Database,
  ExternalLink,
  Eye,
  History,
  Layers3,
  RotateCcw,
  ScrollText,
  Settings2,
  Wrench,
  type LucideIcon,
} from 'lucide-react'

import type { HomepageNavItem } from '../api'
import { normalizeHomepageHref } from '../pages/homepageSnapshot'
import { shortDigest } from '../pages/serviceDetailUtils'
import type { ServiceIntentAction } from '../serviceActionIntent'
import { commandUsageScores, recordCommandUse, seedCommandUsage } from './frequency'
import type { CommandItem, CommandPanel } from './types'

export type ServiceSection =
  | 'overview'
  | 'versions'
  | 'history'
  | 'monitoring'
  | 'logs'
  | 'backup'
  | 'settings'

export type ServiceTarget = {
  stackId: string
  serviceId: string
  section?: ServiceSection
}

/** Everything the catalog needs from the app; injected so it stays testable. */
export type CatalogActions = {
  openService: (target: ServiceTarget) => void
  openStack: (stackId: string) => void
  openSite: (href: string) => void
  /** Current location as an href, so a row can tell it is the page on screen. */
  currentPath: () => string
  runServiceIntent: (
    target: ServiceTarget,
    action: ServiceIntentAction,
    options?: { skipConfirm?: boolean },
  ) => void
  copyText: (value: string) => void | Promise<void>
  serviceHref: (target: ServiceTarget) => string
  stackHref: (stackId: string) => string
}

type ServiceSectionId = Exclude<ServiceSection, 'overview'>

const SERVICE_SECTIONS: Record<ServiceSectionId, { title: string; keywords: string[]; icon: LucideIcon }> = {
  versions: { title: '版本与更新', keywords: ['versions', '版本', '更新'], icon: ArrowUpCircle },
  history: { title: '更新记录', keywords: ['history', '记录'], icon: History },
  monitoring: { title: '资源监控', keywords: ['monitoring', '监控', '资源'], icon: Activity },
  logs: { title: '日志', keywords: ['logs', '日志'], icon: ScrollText },
  backup: { title: '备份', keywords: ['backup', '备份'], icon: Database },
  settings: { title: '服务设置', keywords: ['settings', '设置'], icon: Settings2 },
}

function serviceTitle(item: HomepageNavItem): string {
  return item.homepage?.name?.trim() || item.serviceName
}

/**
 * A row that points at the page already on screen would only push a duplicate
 * history entry and close the palette with nothing changed.
 */
function atCurrent(actions: CatalogActions, path: string) {
  return path === actions.currentPath() ? { disabled: true, disabledReason: '当前所在页面' } : {}
}

function candidateVersionLabel(item: HomepageNavItem): string {
  const candidate = item.candidate
  return candidate?.resolvedTag || candidate?.tag || '暂无候选版本'
}

function sitePanel(item: HomepageNavItem): CommandPanel {
  const site = normalizeHomepageHref(item.homepage?.href)
  return {
    heading: '打开站点',
    summary: item.homepage?.description?.trim() || undefined,
    facts: [
      { label: '地址', value: site ?? '未配置首页地址', mono: true },
      { label: '分组', value: item.homepage?.group?.trim() || '-' },
      { label: '服务', value: `${item.stackName}/${item.serviceName}`, mono: true },
    ],
    confirmLabel: '在新标签页打开',
  }
}

function updatePanel(item: HomepageNavItem): CommandPanel {
  const candidate = item.candidate
  return {
    heading: '更新服务',
    summary: `${serviceTitle(item)} 将排队一个更新任务。`,
    facts: [
      { label: '当前镜像', value: item.imageRef, mono: true },
      { label: '候选版本', value: candidateVersionLabel(item), mono: true },
      { label: '候选摘要', value: candidate?.digest ? shortDigest(candidate.digest) : '-' },
      { label: '架构', value: candidate ? `${candidate.archMatch} · ${candidate.arch.join(', ') || '-'}` : '-' },
      { label: '所属 Stack', value: item.stackName, mono: true },
    ],
    note: '确认后直接排队，不再弹页面对话框；服务页仍会重新校验候选版本、部署检查与并发操作。',
    confirmLabel: '确认更新',
  }
}

function rollbackPanel(item: HomepageNavItem): CommandPanel {
  return {
    heading: '回滚服务',
    summary: `把 ${serviceTitle(item)} 回滚到上次升级前的版本。`,
    facts: [
      { label: '当前镜像', value: item.imageRef, mono: true },
      { label: '所属 Stack', value: item.stackName, mono: true },
    ],
    note: '回滚目标由服务页解析：目标缺失、目标已变化或操作进行中时，页面会给出原因并取消执行。',
    confirmLabel: '确认回滚',
    danger: true,
  }
}

function previewPanel(item: HomepageNavItem): CommandPanel {
  return {
    heading: '预览更新',
    summary: '只做试运行，不替换正在运行的容器。',
    facts: [
      { label: '当前镜像', value: item.imageRef, mono: true },
      { label: '候选版本', value: candidateVersionLabel(item), mono: true },
    ],
    confirmLabel: '运行预览',
  }
}

const INTENT_PANEL: Record<ServiceIntentAction, (item: HomepageNavItem) => CommandPanel> = {
  update: updatePanel,
  rollback: rollbackPanel,
  preview: previewPanel,
}

export type ServiceActionKey =
  | 'site'
  | 'open'
  | 'update'
  | 'versions'
  | 'monitoring'
  | 'logs'
  | 'history'
  | 'rollback'
  | 'preview'
  | 'backup'
  | 'settings'
  | 'stack'
  | 'copy'

/** The only positions that never move: the site and the detail page stay on top. */
const PINNED_SERVICE_ACTIONS: readonly ServiceActionKey[] = ['site', 'open']

const RANKED_SERVICE_ACTIONS: readonly ServiceActionKey[] = [
  'update',
  'versions',
  'monitoring',
  'logs',
  'history',
  'rollback',
  'preview',
  'backup',
  'settings',
  'stack',
  'copy',
]

/**
 * Cold start only: no history yet, so update / versions / monitoring start with
 * virtual counts that put them at 3-5. They decay like real uses, so the default
 * never outranks a habit the operator actually has.
 */
const COLD_START_WEIGHT: Readonly<Record<string, number>> = {
  update: 3,
  versions: 2,
  monitoring: 1,
}

/**
 * Row order for one service's actions: the two pinned rows, then the rest ranked
 * by recorded use across all services. Ties fall back to the key name, so the
 * order is deterministic before any history exists.
 */
export function orderServiceActions(scores?: Readonly<Record<string, number>>): ServiceActionKey[] {
  let ranking = scores
  if (!ranking) {
    seedCommandUsage(COLD_START_WEIGHT)
    ranking = commandUsageScores()
  }
  const ranked = [...RANKED_SERVICE_ACTIONS].sort((left, right) => {
    const delta = (ranking[right] ?? 0) - (ranking[left] ?? 0)
    return delta !== 0 ? delta : left.localeCompare(right)
  })
  return [...PINNED_SERVICE_ACTIONS, ...ranked]
}

function serviceChildren(item: HomepageNavItem, actions: CatalogActions): CommandItem[] {
  const base = { stackId: item.stackId, serviceId: item.serviceId }
  const site = normalizeHomepageHref(item.homepage?.href)
  // Recording inside the row itself keeps the ranking honest: only an action the
  // operator actually picked moves up.
  const tracked = (key: ServiceActionKey, run: () => void | Promise<void>) => () => {
    recordCommandUse(key)
    return run()
  }
  const intent = (action: ServiceIntentAction, title: string, keywords: string[], icon: LucideIcon): CommandItem => ({
    id: `service:${item.serviceId}:${action}`,
    title,
    group: 'operations',
    keywords,
    hint: '跳转并确认',
    icon,
    panel: INTENT_PANEL[action](item),
    // Update and preview both need a candidate; the service page refuses without
    // one, so the row says why instead of promising an update it cannot run.
    disabled: action !== 'rollback' && !item.candidate,
    disabledReason:
      action !== 'rollback' && !item.candidate
        ? action === 'preview'
          ? '暂无候选版本，无法预览'
          : '暂无候选版本，无法更新'
        : undefined,
    // The panel is the confirmation for the two mutating actions, so the page
    // skips its own dialog but keeps every guard.
    run: tracked(action, () =>
      actions.runServiceIntent(base, action, { skipConfirm: action !== 'preview' }),
    ),
  })
  const section = (id: ServiceSectionId): CommandItem => ({
    id: `service:${item.serviceId}:section:${id}`,
    title: SERVICE_SECTIONS[id].title,
    group: 'page',
    keywords: [...SERVICE_SECTIONS[id].keywords, 'section', '分区'],
    icon: SERVICE_SECTIONS[id].icon,
    hint: actions.serviceHref({ ...base, section: id }),
    ...atCurrent(actions, actions.serviceHref({ ...base, section: id })),
    run: tracked(id, () => actions.openService({ ...base, section: id })),
  })

  const byKey: Record<ServiceActionKey, CommandItem> = {
    site: {
      id: `service:${item.serviceId}:site`,
      title: '打开站点',
      group: 'operations',
      keywords: ['site', 'href', '站点', '浏览器', 'open'],
      hint: site ?? undefined,
      icon: ExternalLink,
      disabled: site === null,
      disabledReason: site === null ? '此服务没有配置首页地址' : undefined,
      panel: sitePanel(item),
      run: tracked('site', () => {
        if (site !== null) actions.openSite(site)
      }),
    },
    open: {
      id: `service:${item.serviceId}:open`,
      title: '打开服务详情',
      group: 'page',
      keywords: ['detail', '详情', '打开'],
      hint: actions.serviceHref(base),
      icon: Eye,
      ...atCurrent(actions, actions.serviceHref(base)),
      run: tracked('open', () => actions.openService(base)),
    },
    update: intent('update', '更新服务', ['update', 'upgrade', '更新', '升级'], ArrowUpCircle),
    versions: section('versions'),
    monitoring: section('monitoring'),
    logs: section('logs'),
    history: section('history'),
    rollback: intent('rollback', '回滚服务', ['rollback', '回滚'], RotateCcw),
    preview: intent('preview', '预览更新', ['preview', 'dry-run', '预览'], Wrench),
    backup: section('backup'),
    settings: section('settings'),
    stack: {
      id: `service:${item.serviceId}:stack`,
      title: '打开所属 Stack',
      group: 'page',
      keywords: ['stack', '所属'],
      hint: item.stackName,
      icon: Layers3,
      ...atCurrent(actions, actions.stackHref(item.stackId)),
      run: tracked('stack', () => actions.openStack(item.stackId)),
    },
    copy: {
      id: `service:${item.serviceId}:copy-image`,
      title: '复制镜像引用',
      group: 'operations',
      keywords: ['copy', 'image', '镜像', '复制'],
      hint: item.imageRef,
      icon: Copy,
      run: tracked('copy', () => actions.copyText(item.imageRef)),
    },
  }

  return orderServiceActions().map((key) => byKey[key])
}

function serviceFolder(item: HomepageNavItem, actions: CatalogActions): CommandItem {
  return {
    id: `service:${item.serviceId}`,
    title: serviceTitle(item),
    group: 'catalog',
    keywords: [
      item.serviceName,
      item.stackName,
      item.imageRef,
      item.homepage?.group ?? '',
      item.homepage?.description ?? '',
    ],
    hint: item.stackName,
    icon: Boxes,
    children: () => serviceChildren(item, actions),
  }
}

function stackFolder(stackId: string, stackName: string, members: readonly HomepageNavItem[], actions: CatalogActions): CommandItem {
  return {
    id: `stack:${stackId}`,
    title: `Stack ${stackName}`,
    group: 'catalog',
    keywords: ['stack', '堆栈', stackName],
    hint: `${members.length} 个服务`,
    icon: Layers3,
    children: () => [
      {
        id: `stack:${stackId}:open`,
        title: '打开 Stack 详情',
        group: 'page',
        keywords: ['detail', '详情', '打开'],
        hint: actions.stackHref(stackId),
        icon: Eye,
        ...atCurrent(actions, actions.stackHref(stackId)),
        run: () => actions.openStack(stackId),
      },
      ...members.map((member) => serviceFolder(member, actions)),
    ],
  }
}

/** One searchable entry per service, plus one per stack that expands to its services. */
export function buildCatalogCommands(
  items: readonly HomepageNavItem[],
  actions: CatalogActions,
): CommandItem[] {
  const services: CommandItem[] = []
  const stacks = new Map<string, HomepageNavItem[]>()

  for (const item of items) {
    services.push(serviceFolder(item, actions))
    const members = stacks.get(item.stackId)
    if (members) members.push(item)
    else stacks.set(item.stackId, [item])
  }

  const stackCommands: CommandItem[] = []
  for (const [stackId, members] of stacks) {
    stackCommands.push(stackFolder(stackId, members[0].stackName, members, actions))
  }

  return [...services, ...stackCommands]
}
