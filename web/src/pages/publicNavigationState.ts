import type { PublicNavigationResponse, PublicNavigationViewer } from '../api'
import { authNavigationUrl } from '../authBoundary'
import { canManage, publicAccountSwitchTarget } from '../publicNavigationCommands'

export type PublicNavigationDataState = {
  data: PublicNavigationResponse | null
  error: string | null
}

export type PublicNavigationSettleResult =
  | { ok: true; data: PublicNavigationResponse }
  | { ok: false; error: unknown }

export type PublicNavigationEmptyState = 'loading' | 'unavailable' | 'empty' | null

export function publicNavigationEmptyState(
  data: PublicNavigationResponse | null,
  error: string | null,
  loading: boolean,
): PublicNavigationEmptyState {
  if (loading && !data) return 'loading'
  if (!loading && !data && error) return 'unavailable'
  if (!loading && data && data.categories.length === 0) return 'empty'
  return null
}

export function settlePublicNavigation(
  previous: PublicNavigationDataState,
  result: PublicNavigationSettleResult,
): PublicNavigationDataState {
  if (result.ok) return { data: result.data, error: null }
  return {
    data: previous.data,
    error: result.error instanceof Error ? result.error.message : '公开导航暂时不可用',
  }
}

export type PublicAccountView =
  | { kind: 'login'; loginTarget: string }
  | { kind: 'static' }
  | {
      kind: 'menu'
      label: string
      avatarUrl: string | null
      canEnterConsole: boolean
      logoutUrl: string | null
      switchTarget: string | null
    }

export function publicAccountView(viewer: PublicNavigationViewer): PublicAccountView {
  if (viewer.conclusion === 'unauthorized') {
    const loginTarget = authNavigationUrl(viewer.loginUrl)
    return loginTarget ? { kind: 'login', loginTarget } : { kind: 'static' }
  }
  const label =
    viewer.conclusion === 'public_mode'
      ? '公开模式'
      : viewer.displayName?.trim() || '已登录'
  return {
    kind: 'menu',
    label,
    avatarUrl: viewer.avatarUrl ?? null,
    canEnterConsole: canManage(viewer),
    logoutUrl: viewer.logoutUrl ?? null,
    switchTarget: publicAccountSwitchTarget(viewer),
  }
}
