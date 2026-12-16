/**
 * A guarded service operation requested from outside the service page, such as
 * the command palette. The page keeps its own guards (busy, candidate, rollback
 * target, deploy check): the intent only selects the action, never bypasses them.
 */
export type ServiceIntentAction = 'update' | 'preview' | 'rollback'

export type ServiceActionIntent = {
  stackId: string
  serviceId: string
  action: ServiceIntentAction
  /**
   * True when the operator already confirmed inside the command palette's side
   * panel. The page then skips its own dialog but still runs every guard.
   */
  confirmed?: boolean
}

export type ServiceActionIntentPeek = {
  action: ServiceIntentAction
  confirmed: boolean
}

const SERVICE_ACTION_INTENT_KEY = 'dockrev:service:action-intent'

export const SERVICE_ACTION_INTENT_EVENT = 'dockrev:service-action-intent'

function storage(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

function isIntentAction(value: unknown): value is ServiceIntentAction {
  return value === 'update' || value === 'preview' || value === 'rollback'
}

/**
 * Queue an action for a service page. Navigation mounts a fresh page after this
 * call returns, so the intent is stored for the page to pick up on mount; a page
 * already showing the service receives the event instead.
 */
export function requestServiceActionIntent(intent: ServiceActionIntent) {
  storage()?.setItem(SERVICE_ACTION_INTENT_KEY, JSON.stringify(intent))
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<ServiceActionIntent>(SERVICE_ACTION_INTENT_EVENT, { detail: intent }))
}

export function peekServiceActionIntent(serviceId: string): ServiceActionIntentPeek | null {
  const raw = storage()?.getItem(SERVICE_ACTION_INTENT_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<ServiceActionIntent>
    if (parsed.serviceId !== serviceId) return null
    if (!isIntentAction(parsed.action)) return null
    return { action: parsed.action, confirmed: parsed.confirmed === true }
  } catch {
    return null
  }
}

export function clearServiceActionIntent() {
  storage()?.removeItem(SERVICE_ACTION_INTENT_KEY)
}
