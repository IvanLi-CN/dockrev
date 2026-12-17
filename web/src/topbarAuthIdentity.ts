import type { SettingsResponse } from './api'
import type { AuthRequiredDetails } from './authBoundary'
import type { AuthScheme } from './api/types'
import { authSchemeLabel, normalizeAuthScheme } from './authScheme'

type TopbarAuthIdentitySource = {
  authorizationMode?: string | null
  currentGroups?: string[] | null
  currentUser?: string | null
  avatarUrl?: string | null
  forwardHeaderName?: string | null
  groupHeaderName?: string | null
  matchedBy?: string | null
  scheme?: string | null
  loginUrl?: string | null
  logoutUrl?: string | null
  identityProviderIssuer?: string | null
}

export type TopbarAuthIdentity = {
  triggerLabel: string
  currentUser: string
  currentGroups: string
  currentGroupsList: string[]
  avatarUrl: string | null
  authSource: string
  scheme: AuthScheme | null
  authorizationMode: string
  matchedBy: string
  forwardHeaderName: string
  groupHeaderName: string
  identityProviderIssuer: string | null
  loginUrl: string | null
  logoutUrl: string | null
}

const AUTHORIZATION_MODE_LABELS: Record<string, string> = {
  group_only: '仅组',
  public_mode: '公开模式（不校验身份）',
  unconfigured: '未配置 allowlist',
  user_only: '仅用户',
  user_or_group: '用户或组任一命中',
}

const MATCHED_BY_LABELS: Record<string, string> = {
  anonymous_dev: '开发环境匿名',
  group: '用户组',
  public: '公开访问',
  user: '用户',
}

function trimOrNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim()
  return trimmed ? trimmed : null
}

function normalizeGroups(groups: string[] | null | undefined): string[] {
  if (!Array.isArray(groups)) return []
  return groups
    .map((value) => value.trim())
    .filter(Boolean)
}

function displayOrDash(value: string | null | undefined): string {
  return trimOrNull(value) ?? '-'
}

function hasControlCharacter(value: string): boolean {
  return Array.from(value).some((char) => {
    const code = char.charCodeAt(0)
    return code < 32 || code === 127
  })
}

function normalizeAvatarUrl(value: string | null | undefined): string | null {
  const trimmed = trimOrNull(value)
  if (!trimmed || trimmed.length > 2048 || hasControlCharacter(trimmed)) return null
  const lower = trimmed.toLowerCase()
  if (lower.startsWith('https://') || lower.startsWith('http://')) return trimmed
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed
  return null
}

function normalizeAuthPath(value: string | null | undefined): string | null {
  const trimmed = trimOrNull(value)
  if (!trimmed || trimmed.length > 2048 || hasControlCharacter(trimmed)) return null
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed
  return null
}

function labelFromMap(raw: string | null, labels: Record<string, string>): string {
  if (!raw) return '-'
  return labels[raw] ?? raw
}

function resolveTriggerLabel(
  currentUser: string | null,
  currentGroups: string[],
  matchedBy: string | null,
  scheme: AuthScheme | null,
): string {
  if (currentUser) return currentUser
  if (currentGroups.length > 0) return `组：${currentGroups[0]}`
  if (matchedBy === 'anonymous_dev') return '匿名开发'
  if (matchedBy === 'public' || scheme === 'public') return authSchemeLabel('public')
  return '未识别身份'
}

function buildTopbarAuthIdentity(source?: TopbarAuthIdentitySource | null): TopbarAuthIdentity {
  const currentUser = trimOrNull(source?.currentUser)
  const currentGroupsList = normalizeGroups(source?.currentGroups)
  const authorizationMode = trimOrNull(source?.authorizationMode)
  const matchedBy = trimOrNull(source?.matchedBy)
  const scheme = normalizeAuthScheme(source?.scheme)

  return {
    triggerLabel: resolveTriggerLabel(currentUser, currentGroupsList, matchedBy, scheme),
    currentUser: displayOrDash(currentUser),
    currentGroups: currentGroupsList.length > 0 ? currentGroupsList.join(', ') : '-',
    currentGroupsList,
    avatarUrl: normalizeAvatarUrl(source?.avatarUrl),
    authSource: authSchemeLabel(scheme),
    scheme,
    authorizationMode: labelFromMap(authorizationMode, AUTHORIZATION_MODE_LABELS),
    matchedBy: labelFromMap(matchedBy, MATCHED_BY_LABELS),
    forwardHeaderName: displayOrDash(source?.forwardHeaderName),
    groupHeaderName: displayOrDash(source?.groupHeaderName),
    identityProviderIssuer: trimOrNull(source?.identityProviderIssuer),
    loginUrl: normalizeAuthPath(source?.loginUrl),
    logoutUrl: normalizeAuthPath(source?.logoutUrl),
  }
}

export function buildTopbarAuthIdentityFromSettings(auth?: SettingsResponse['auth'] | null): TopbarAuthIdentity {
  return buildTopbarAuthIdentity(auth)
}

export function buildTopbarAuthIdentityFromAuthRequired(auth?: AuthRequiredDetails | null): TopbarAuthIdentity {
  return buildTopbarAuthIdentity(auth)
}

export function buildFallbackTopbarAuthIdentity(): TopbarAuthIdentity {
  return buildTopbarAuthIdentity(null)
}
