import type { ServiceLifecycleState } from './types'

export type PublicNavigationConclusion =
  | 'unauthorized'
  | 'forbidden'
  | 'administrator'
  | 'public_mode'

export type PublicNavigationViewer = {
  conclusion: PublicNavigationConclusion
  displayName?: string | null
  avatarUrl?: string | null
  loginUrl?: string | null
  logoutUrl?: string | null
}

export type PublicNavigationEntry = {
  name: string
  description: string
  icon?: string | null
  href: string
  status: ServiceLifecycleState
}

export type PublicNavigationCategory = {
  name: string
  entries: PublicNavigationEntry[]
}

export type PublicNavigationResponse = {
  generatedAt: string
  viewer: PublicNavigationViewer
  categories: PublicNavigationCategory[]
}
