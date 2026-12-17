export type DemoSceneId =
  | 'public-navigation'
  | 'overview'
  | 'services'
  | 'service-actions'
  | 'service-versions'
  | 'queue'
  | 'queue-logs'
  | 'settings'
  | 'ghcr-registry'
  | 'cleanup'
  | 'deploy-check'

/**
 * Dockrev has a single authorization outcome: the current identity either
 * matches the allowlist or is refused. A refusal has two causes worth reviewing:
 * no identity at all (`401 auth_required`) and a confirmed identity outside the
 * allowlist (`403 forbidden`). There are no role tiers, so the demo offers
 * exactly these three states.
 */
export type DemoPersonaId = 'allowed' | 'anonymous' | 'blocked'

/** The authentication scheme a deployment declares through DOCKREV_AUTH_MODE. */
export type DemoAuthScheme = 'forward' | 'oidc' | 'public'

/** Legacy share links used role-like personas; they map onto the real states. */
export const LEGACY_PERSONA_MAP: Record<string, DemoPersonaId> = {
  guest: 'blocked',
  user: 'allowed',
  admin: 'allowed',
}

export type DemoConnection = 'online' | 'offline'

export type DemoDelayMode = 'normal' | 'slow' | 'custom'

export type DemoMotionPreference = 'system' | 'reduce'

export type DemoAsyncCase =
  | 'default'
  | 'cold'
  | 'cache-refresh'
  | 'error'
  | 'job-detail-retry'

export type DemoManagementEventsMode = 'default' | 'reconnecting'

export type DemoCleanupScenario =
  | 'cleanup-console-storage-normal'
  | 'cleanup-console-confirm-pending'
  | 'cleanup-console-confirm-failed'

/**
 * How much data the demo seeds. `sample` is the hand-written fixture a scene
 * needs to show one screen; `realistic` adds a second, larger world so a
 * reviewer can judge lists, grids, the queue and the command palette at scale.
 */
export type DemoDataVolume = 'sample' | 'realistic'

/**
 * Everything a reviewer can reproduce from a URL. Scene and environment state
 * live in the query string; panel geometry and open/closed state stay local.
 *
 * `theme` is not duplicated here: the product owns the preference and the
 * inspector reads/writes it, so a single source stays authoritative.
 */
export type DemoShareState = {
  sceneId: DemoSceneId
  persona: DemoPersonaId
  scheme: DemoAuthScheme
  connection: DemoConnection
  delay: DemoDelayMode
  delayMs: number
  motion: DemoMotionPreference
  asyncCase: DemoAsyncCase
  events: DemoManagementEventsMode
  cleanup: DemoCleanupScenario
  volume: DemoDataVolume
  controlsHidden: boolean
}

export type DemoShareStatePatch = Partial<DemoShareState>

export type DemoMutationRecord = {
  id: string
  at: string
  label: string
  detail: string
  route: string
}

export type DemoSessionSnapshot = {
  shareState: DemoShareState
  fixtureState: 'seeded' | 'modified'
  fixtureBytes: number
  mutations: DemoMutationRecord[]
}
