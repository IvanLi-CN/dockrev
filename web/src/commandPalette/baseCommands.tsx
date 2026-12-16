import { useMemo } from 'react'
import {
  Gauge,
  LayoutDashboard,
  ListChecks,
  Monitor,
  Moon,
  Settings,
  Sun,
  Trash2,
} from 'lucide-react'
import { usePwaStatus } from '../pwaStatus'
import { href, navigate, type Route, type SettingsSection } from '../routes'
import {
  cycleThemePreference,
  getSystemTheme,
  getThemePreference,
  setThemePreference,
  type ThemePreference,
} from '../theme'
import type { CommandItem } from './types'

const SETTINGS_SECTIONS: Array<{ section: SettingsSection; title: string; keywords: string[] }> = [
  { section: 'account', title: '账户与鉴权', keywords: ['account', 'auth', '鉴权'] },
  { section: 'maintenance', title: '维护工具', keywords: ['maintenance', 'self-upgrade', '维护'] },
  { section: 'backup', title: '备份', keywords: ['backup', '备份'] },
  { section: 'monitoring', title: '资源监控', keywords: ['monitoring', '资源'] },
  { section: 'schedules', title: '定时任务', keywords: ['schedules', 'cron', '定时'] },
  { section: 'release-notes', title: '更新日志', keywords: ['release-notes', 'octorill', '更新日志'] },
  { section: 'notifications', title: '通知', keywords: ['notifications', '通知'] },
  { section: 'integrations', title: '实例与集成', keywords: ['integrations', 'base url', '集成'] },
]

const SERVICE_SECTIONS: Array<{ section: string; title: string; keywords: string[] }> = [
  { section: 'overview', title: '概览', keywords: ['overview'] },
  { section: 'versions', title: '版本', keywords: ['versions', '版本'] },
  { section: 'history', title: '更新记录', keywords: ['history', '记录'] },
  { section: 'monitoring', title: '监控', keywords: ['monitoring', '监控'] },
  { section: 'logs', title: '日志', keywords: ['logs', '日志'] },
  { section: 'backup', title: '备份', keywords: ['backup', '备份'] },
  { section: 'settings', title: '设置', keywords: ['settings', '设置'] },
]

const THEME_ITEMS: Array<{ preference: ThemePreference; title: string; icon: typeof Sun }> = [
  { preference: 'system', title: '主题：跟随系统', icon: Monitor },
  { preference: 'light', title: '主题：亮色', icon: Sun },
  { preference: 'dark', title: '主题：暗色', icon: Moon },
]

/**
 * Shell-owned commands: navigation, route context, theme, and PWA controls.
 * Everything here is derivable from the current route, so no page has to wire it.
 */
export function useBaseCommands(route: Route): CommandItem[] {
  const { installCapability, requestPwaInstall, applyUpdate, checkForUpdates, updatePhase } = usePwaStatus()
  const currentTheme = getThemePreference()

  return useMemo(() => {
    const commands: CommandItem[] = []

    // A row that points at the current location would only append a duplicate
    // history entry: `navigate` always pushes, and the route snapshot is the
    // pathname, so Back would land on the same URL and appear dead.
    const goTo = (target: Route) => {
      if (href(target) === href(route)) return
      navigate(target)
    }

    commands.push(
      {
        id: 'navigate-overview',
        title: '导航概览',
        group: 'navigate',
        keywords: ['overview', 'home', '首页', '概览'],
        hint: href({ name: 'overview' }),
        icon: LayoutDashboard,
        run: () => goTo({ name: 'overview' }),
      },
      {
        id: 'navigate-queue',
        title: '任务队列',
        group: 'navigate',
        keywords: ['queue', 'jobs', '任务', '队列'],
        hint: href({ name: 'queue' }),
        icon: ListChecks,
        run: () => goTo({ name: 'queue' }),
      },
      {
        id: 'navigate-services',
        title: '运维大盘',
        group: 'navigate',
        keywords: ['services', 'stacks', '服务', '大盘'],
        hint: href({ name: 'services' }),
        icon: Gauge,
        run: () => goTo({ name: 'services' }),
      },
      {
        id: 'navigate-cleanup',
        title: '清理',
        group: 'navigate',
        keywords: ['cleanup', 'prune', '清理'],
        hint: href({ name: 'cleanup' }),
        icon: Trash2,
        run: () => goTo({ name: 'cleanup' }),
      },
      {
        id: 'navigate-settings',
        title: '系统设置',
        group: 'navigate',
        keywords: ['settings', '设置'],
        hint: href({ name: 'settings' }),
        icon: Settings,
        run: () => goTo({ name: 'settings' }),
      },
    )

    for (const entry of SETTINGS_SECTIONS) {
      commands.push({
        id: `settings-${entry.section}`,
        title: `设置：${entry.title}`,
        group: 'settings',
        keywords: entry.keywords,
        hint: href({ name: 'settings', section: entry.section }),
        run: () => goTo({ name: 'settings', section: entry.section }),
      })
    }

    commands.push(
      {
        id: 'queue-version-inference',
        title: '版本推测',
        group: 'navigate',
        keywords: ['version-inference', '镜像', '推测'],
        hint: href({ name: 'version-inference' }),
        run: () => goTo({ name: 'version-inference' }),
      },
      {
        id: 'queue-ghcr-webhooks',
        title: 'GHCR Webhook 队列',
        group: 'navigate',
        keywords: ['ghcr', 'webhook', '队列'],
        hint: href({ name: 'ghcr-webhooks' }),
        run: () => goTo({ name: 'ghcr-webhooks' }),
      },
      {
        id: 'queue-ghcr-webhook-inbox',
        title: 'Webhook 收件箱',
        group: 'navigate',
        keywords: ['ghcr', 'webhook', 'inbox', '收件箱'],
        hint: href({ name: 'ghcr-webhook-inbox' }),
        run: () => goTo({ name: 'ghcr-webhook-inbox' }),
      },
      {
        id: 'settings-ghcr-webhook-registry',
        title: 'GHCR Webhook 维护',
        group: 'settings',
        keywords: ['ghcr', 'webhook', 'registry', '维护'],
        hint: href({ name: 'ghcr-webhook-registry' }),
        run: () => goTo({ name: 'ghcr-webhook-registry' }),
      },
      {
        id: 'navigate-deploy-check',
        title: '部署检查',
        group: 'navigate',
        keywords: ['deploy-check', '部署', '自检'],
        hint: href({ name: 'deploy-check' }),
        run: () => goTo({ name: 'deploy-check' }),
      },
    )

    for (const entry of THEME_ITEMS) {
      commands.push({
        id: `theme-${entry.preference}`,
        title: entry.title,
        group: 'prefs',
        keywords: ['theme', '主题', entry.preference],
        hint: entry.preference === currentTheme ? '当前' : undefined,
        icon: entry.icon,
        run: () => setThemePreference(entry.preference),
      })
    }
    commands.push({
      id: 'theme-cycle',
      // The cycle order starts from the system theme, so naming it here would
      // state the opposite order on a light desktop.
      title: '切换主题',
      group: 'prefs',
      keywords: ['theme', 'cycle', '切换主题'],
      run: () =>
        setThemePreference(cycleThemePreference(getThemePreference(), getSystemTheme())),
    })

    commands.push({
      id: 'pwa-install',
      title: '安装 Dockrev',
      group: 'prefs',
      keywords: ['install', 'pwa', '安装'],
      disabled: !installCapability,
      disabledReason: '当前浏览器不支持应用安装',
      run: () => {
        void requestPwaInstall()
      },
    })
    commands.push({
      id: 'pwa-apply-update',
      title: '立即应用更新',
      group: 'prefs',
      keywords: ['pwa', 'update', '更新', '刷新'],
      // The bubble is visible for every non-idle phase, but `applyUpdate` only
      // acts on `ready`; the row follows the command, not the bubble.
      disabled: updatePhase !== 'ready',
      disabledReason: '当前没有待应用的更新',
      run: () => {
        void applyUpdate()
      },
    })
    commands.push({
      id: 'pwa-check-update',
      title: '重新检查更新',
      group: 'prefs',
      keywords: ['pwa', 'check', '检查更新'],
      run: () => {
        void checkForUpdates()
      },
    })

    if (route.name === 'service') {
      const { stackId, serviceId } = route
      const currentSection = route.section ?? 'overview'
      for (const entry of SERVICE_SECTIONS) {
        commands.push({
          id: `service-section-${entry.section}`,
          title: `服务分区：${entry.title}`,
          group: 'page',
          keywords: [...entry.keywords, 'section', '分区'],
          hint: entry.section === currentSection ? '当前' : undefined,
          run: () =>
            goTo({
              name: 'service',
              stackId,
              serviceId,
              section: entry.section as typeof currentSection,
            }),
        })
      }
      commands.push({
        id: 'service-open-stack',
        title: '打开所属 Stack 详情',
        group: 'page',
        keywords: ['stack', 'stack-details', '所属'],
        hint: href({ name: 'stack', stackId }),
        run: () => navigate({ name: 'stack', stackId }),
      })
    }

    if (route.name === 'stack') {
      commands.push({
        id: 'stack-back-to-services',
        title: '返回服务列表',
        group: 'page',
        keywords: ['services', '返回'],
        hint: href({ name: 'services' }),
        run: () => navigate({ name: 'services' }),
      })
    }

    if (route.name === 'job') {
      commands.push({
        id: 'job-back-to-queue',
        title: '返回任务队列',
        group: 'page',
        keywords: ['queue', '返回'],
        hint: href({ name: 'queue' }),
        run: () => navigate({ name: 'queue' }),
      })
    }

    if (route.name === 'ghcr-webhook-registry') {
      commands.push({
        id: 'ghcr-registry-back-to-settings',
        title: '返回系统设置',
        group: 'page',
        keywords: ['settings', '返回'],
        hint: href({ name: 'settings' }),
        run: () => navigate({ name: 'settings' }),
      })
    }

    return commands
  }, [applyUpdate, checkForUpdates, currentTheme, installCapability, requestPwaInstall, route, updatePhase])
}
