import { useEffect, useRef } from 'react'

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

/**
 * How long a queued intent stays valid. Navigation plus a page load is seconds;
 * anything older belongs to a visit that never happened and must not fire.
 */
export const SERVICE_ACTION_INTENT_TTL_MS = 60_000
/**
 * A timestamp further ahead than this is not a fresh intent but a broken one:
 * after a backward clock step an old confirmation would otherwise count as new
 * for as long as the step lasted.
 */
const INTENT_FUTURE_SKEW_MS = 5_000

type StoredIntent = ServiceActionIntent & { createdAt: number }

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
  storage()?.setItem(SERVICE_ACTION_INTENT_KEY, JSON.stringify({ ...intent, createdAt: Date.now() }))
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<ServiceActionIntent>(SERVICE_ACTION_INTENT_EVENT, { detail: intent }))
}

export function peekServiceActionIntent(serviceId: string): ServiceActionIntentPeek | null {
  const raw = storage()?.getItem(SERVICE_ACTION_INTENT_KEY)
  if (!raw) return null
  let parsed: Partial<StoredIntent> | null
  try {
    parsed = JSON.parse(raw) as Partial<StoredIntent>
  } catch {
    parsed = null
  }
  // Unreadable or unknown: dropped instead of reused.
  if (
    !parsed ||
    !isIntentAction(parsed.action) ||
    typeof parsed.createdAt !== 'number'
  ) {
    clearServiceActionIntent()
    return null
  }
  // Older than the navigation window, or stamped ahead of this clock: neither
  // is an intent anybody will honour, and a stale one would fire an unconfirmed
  // update on an unrelated later visit.
  const age = Date.now() - parsed.createdAt
  if (age > SERVICE_ACTION_INTENT_TTL_MS || age < -INTENT_FUTURE_SKEW_MS) {
    clearServiceActionIntent()
    return null
  }
  // Another service's intent belongs to a page that has not mounted yet.
  if (parsed.serviceId !== serviceId) return null
  return { action: parsed.action, confirmed: parsed.confirmed === true }
}

export function clearServiceActionIntent() {
  storage()?.removeItem(SERVICE_ACTION_INTENT_KEY)
}

/**
 * Consume intents for one service page: an intent left before navigation is
 * taken once the service is loaded, later ones arrive as events. The handler is
 * read through a ref, so a new closure does not re-subscribe the listener.
 */
export function useServiceActionIntent(
  serviceId: string,
  ready: boolean,
  handler: (request: ServiceActionIntentPeek) => void,
) {
  const handlerRef = useRef(handler)
  useEffect(() => {
    handlerRef.current = handler
  })
  const dropTimerRef = useRef<number | null>(null)
  useEffect(() => {
    // A pending intent belongs to the navigation that queued it. Leaving the
    // page without consuming it drops it: 60 seconds is long enough for an
    // unrelated visit to fire a confirmed update nobody asked for again.
    if (dropTimerRef.current !== null) {
      window.clearTimeout(dropTimerRef.current)
      dropTimerRef.current = null
    }
    return () => {
      // Deferred by a tick: StrictMode disposes and immediately re-runs this
      // effect, and dropping the intent there would lose a live confirmation.
      dropTimerRef.current = window.setTimeout(() => {
        dropTimerRef.current = null
        if (peekServiceActionIntent(serviceId)) clearServiceActionIntent()
      }, 0)
    }
  }, [serviceId])
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (ready) {
      const pending = peekServiceActionIntent(serviceId)
      if (pending) {
        clearServiceActionIntent()
        handlerRef.current(pending)
      }
    }
    const onIntent = (event: Event) => {
      // A page that is still loading takes the intent from storage once it is
      // ready; consuming it here would drop the confirmation on the floor.
      if (!ready) return
      const intent = (event as CustomEvent<Partial<ServiceActionIntent>>).detail
      if (!intent || intent.serviceId !== serviceId || !isIntentAction(intent.action)) return
      clearServiceActionIntent()
      handlerRef.current({ action: intent.action, confirmed: intent.confirmed === true })
    }
    window.addEventListener(SERVICE_ACTION_INTENT_EVENT, onIntent)
    return () => window.removeEventListener(SERVICE_ACTION_INTENT_EVENT, onIntent)
  }, [ready, serviceId])
}
