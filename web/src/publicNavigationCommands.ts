import type { PublicNavigationCategory, PublicNavigationViewer } from './api'
import { authNavigationUrl, signOutAndReload } from './authBoundary'
import type { CommandItem } from './commandPalette'

export function canManage(viewer: PublicNavigationViewer): boolean {
  return viewer.conclusion === 'administrator' || viewer.conclusion === 'public_mode'
}

export function publicAccountSwitchTarget(viewer: PublicNavigationViewer): string | null {
  if (viewer.conclusion !== 'forbidden') return null
  const target = authNavigationUrl(viewer.loginUrl)
  return target ? `${target}?switch=1` : null
}

export function buildPublicCommands(
  viewer: PublicNavigationViewer | null,
  categories: readonly PublicNavigationCategory[],
  onSelectCategory: (index: number) => void,
): CommandItem[] {
  const commands: CommandItem[] = []
  categories.forEach((category, categoryIndex) => {
    commands.push({
      id: `public-category-${categoryIndex}`,
      title: `分类：${category.name}`,
      group: 'public',
      keywords: ['分类', category.name],
      run: () => onSelectCategory(categoryIndex),
    })
    category.entries.forEach((entry, entryIndex) => {
      commands.push({
        id: `public-service-${categoryIndex}-${entryIndex}`,
        title: entry.name,
        group: 'public',
        keywords: [category.name, entry.description, entry.name],
        hint: entry.href,
        run: () => {
          window.open(entry.href, '_blank', 'noopener,noreferrer')
        },
      })
    })
  })
  if (!viewer) return commands
  if (viewer.conclusion === 'unauthorized' && viewer.loginUrl) {
    commands.push({
      id: 'public-login',
      title: '登录',
      group: 'public',
      keywords: ['login', '登录', '管理员'],
      run: () => {
        const target = authNavigationUrl(viewer.loginUrl)
        if (target) window.location.assign(target)
      },
    })
  }
  if (
    (viewer.conclusion === 'forbidden' || canManage(viewer)) &&
    viewer.logoutUrl
  ) {
    commands.push({
      id: 'public-logout',
      title: '退出登录',
      group: 'public',
      keywords: ['logout', '退出', '登出'],
      run: () => {
        void signOutAndReload(viewer.logoutUrl, publicAccountSwitchTarget(viewer))
      },
    })
  }
  return commands
}
