export const PUBLIC_NAV_REFRESH_MS = 60_000

type Listener = (event: Event) => void

interface EventTargetLike {
  addEventListener(type: string, listener: Listener): void
  removeEventListener(type: string, listener: Listener): void
}

interface DocumentLike extends EventTargetLike {
  visibilityState?: DocumentVisibilityState
}

type Scheduler = {
  setInterval: (callback: () => void, delayMs: number) => unknown
  clearInterval: (handle: unknown) => void
}

const defaultScheduler: Scheduler = {
  setInterval: (callback, delayMs) => globalThis.setInterval(callback, delayMs),
  clearInterval: (handle) => globalThis.clearInterval(handle as ReturnType<typeof setInterval>),
}

export function createPublicNavigationRefresh(options: {
  refresh: () => void | Promise<void>
  windowTarget?: EventTargetLike | null
  documentTarget?: DocumentLike | null
  scheduler?: Scheduler
  intervalMs?: number
}) {
  const scheduler = options.scheduler ?? defaultScheduler
  const windowTarget =
    options.windowTarget ?? (typeof window === 'undefined' ? null : window)
  const documentTarget =
    options.documentTarget ?? (typeof document === 'undefined' ? null : document)
  const intervalMs = options.intervalMs ?? PUBLIC_NAV_REFRESH_MS
  let disposed = false
  let inFlight = false
  let pending = false
  let timer: unknown = null

  const isVisible = () =>
    !documentTarget ||
    documentTarget.visibilityState === undefined ||
    documentTarget.visibilityState === 'visible'

  const run = () => {
    if (disposed) return
    if (inFlight) {
      pending = true
      return
    }
    inFlight = true
    void Promise.resolve()
      .then(() => options.refresh())
      .catch(() => undefined)
      .finally(() => {
        inFlight = false
        if (pending && !disposed) {
          pending = false
          run()
        }
      })
  }

  const onFocus = () => {
    if (isVisible()) run()
  }
  const onVisibility = () => {
    if (isVisible()) run()
  }

  return {
    attach() {
      windowTarget?.addEventListener('focus', onFocus)
      documentTarget?.addEventListener('visibilitychange', onVisibility)
      timer = scheduler.setInterval(() => {
        if (isVisible()) run()
      }, intervalMs)
    },
    request: run,
    dispose() {
      disposed = true
      pending = false
      windowTarget?.removeEventListener('focus', onFocus)
      documentTarget?.removeEventListener('visibilitychange', onVisibility)
      if (timer !== null) scheduler.clearInterval(timer)
      timer = null
    },
  }
}
