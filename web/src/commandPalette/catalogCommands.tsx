import { useEffect, useMemo, useState } from 'react'

import { getHomepageNav, type HomepageNavItem } from '../api'
import { currentRoutePathname, href, navigate, parseRoute, type Route } from '../routes'
import { requestServiceActionIntent } from '../serviceActionIntent'
import { buildCatalogCommands, type CatalogActions } from './catalog'
import { useCommandPaletteOpen } from './registry'
import type { CommandItem } from './types'

const CATALOG_TTL_MS = 60_000

/** The current location in the same shape as `href`, so the two compare. */
function locationHref(): string {
  return href(parseRoute(currentRoutePathname()))
}

/**
 * `navigate` always pushes and the route snapshot is the pathname, so re-opening
 * the page the operator is on would add a history entry Back cannot tell apart
 * from the current one.
 */
function goTo(target: Route) {
  if (href(target) === locationHref()) return
  navigate(target)
}

let cachedItems: readonly HomepageNavItem[] = []
let cachedAt = 0
let pendingRequest: Promise<readonly HomepageNavItem[]> | null = null

/** Fetched on first open and reused for a minute, so the palette costs nothing until used. */
function loadCatalog(): Promise<readonly HomepageNavItem[]> {
  if (cachedAt !== 0 && Date.now() - cachedAt < CATALOG_TTL_MS) return Promise.resolve(cachedItems)
  if (pendingRequest) return pendingRequest
  pendingRequest = getHomepageNav()
    .then((response) => {
      cachedItems = response.items
      cachedAt = Date.now()
      return cachedItems
    })
    .finally(() => {
      pendingRequest = null
    })
  return pendingRequest
}

/**
 * Service and stack entries for the palette. Each one is a folder: choosing it
 * lists that target's own actions instead of navigating straight away.
 */
export function useCatalogCommands(): CommandItem[] {
  const open = useCommandPaletteOpen()
  const [items, setItems] = useState<readonly HomepageNavItem[]>(cachedItems)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    void loadCatalog().then(
      (next) => {
        if (!cancelled) setItems(next)
      },
      () => {
        // A failed lookup leaves the rest of the palette usable; the next open retries.
      },
    )
    return () => {
      cancelled = true
    }
  }, [open])

  const actions = useMemo<CatalogActions>(
    () => ({
      openService: (target) =>
        goTo({
          name: 'service',
          stackId: target.stackId,
          serviceId: target.serviceId,
          section: target.section,
        }),
      openStack: (stackId) => goTo({ name: 'stack', stackId }),
      currentPath: locationHref,
      openSite: (site) => {
        window.open(site, '_blank', 'noopener,noreferrer')
      },
      runServiceIntent: (target, action, options) => {
        // A page that is already mounted takes the intent as an event; pushing
        // the same service again would drop the open section and add a history
        // entry for the page the operator is on.
        const current = parseRoute(currentRoutePathname())
        const onTargetPage =
          current.name === 'service' &&
          current.stackId === target.stackId &&
          current.serviceId === target.serviceId
        if (!onTargetPage) {
          navigate({
            name: 'service',
            stackId: target.stackId,
            serviceId: target.serviceId,
          })
        }
        requestServiceActionIntent({ ...target, action, confirmed: options?.skipConfirm === true })
      },
      copyText: (value) => {
        // Clipboard is secure-context only: a plain http LAN deployment has no
        // navigator.clipboard, and the palette has to say so instead of throwing
        // a TypeError into the footer.
        const clipboard = navigator.clipboard
        if (!clipboard?.writeText) throw new Error('当前环境不支持剪贴板')
        return clipboard.writeText(value)
      },
      serviceHref: (target) =>
        href({
          name: 'service',
          stackId: target.stackId,
          serviceId: target.serviceId,
          section: target.section,
        }),
      stackHref: (stackId) => href({ name: 'stack', stackId }),
    }),
    [],
  )

  return useMemo(() => buildCatalogCommands(items, actions), [actions, items])
}
