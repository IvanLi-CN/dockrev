import type { AuthScheme } from './api/types'

export const AUTH_SCHEMES: readonly AuthScheme[] = ['forward', 'oidc', 'public']

const AUTH_SCHEME_LABELS: Record<AuthScheme, string> = {
  forward: 'Forward Auth',
  oidc: 'OIDC',
  public: '公开模式',
}

export function normalizeAuthScheme(value: string | null | undefined): AuthScheme | null {
  const trimmed = (value ?? '').trim().toLowerCase()
  return AUTH_SCHEMES.find((scheme) => scheme === trimmed) ?? null
}

/** Identity source as the deployment declares it, never a fixed assumption. */
export function authSchemeLabel(scheme: AuthScheme | null): string {
  return scheme ? AUTH_SCHEME_LABELS[scheme] : '未知方案'
}

export function authSchemeCardTitle(scheme: AuthScheme | null): string {
  switch (scheme) {
    case 'forward':
      return '鉴权（Forward Auth）'
    case 'oidc':
      return '鉴权（OIDC）'
    case 'public':
      return '访问控制（公开模式）'
    default:
      return '鉴权'
  }
}

export function authSchemeCardDescription(scheme: AuthScheme | null): string {
  switch (scheme) {
    case 'forward':
      return '认证由入口代理负责；Dockrev 按用户/组执行项目侧鉴权（运行时只读）'
    case 'oidc':
      return '认证由身份提供方负责、登录会话由 Dockrev 持有；Dockrev 按用户/组执行项目侧鉴权（运行时只读）'
    case 'public':
      return '该实例显式声明为公开模式；Dockrev 不校验身份，全部功能直接可用（运行时只读）'
    default:
      return 'Dockrev 按当前请求携带的身份执行项目侧鉴权（运行时只读）'
  }
}
