import { useEffect, useMemo, useState } from 'react'

import { getHomepageNav, type HomepageNavItem } from '../api'
import { href, navigate } from '../routes'
import { requestServiceActionIntent } from '../serviceActionIntent'
import { buildCatalogCommands, type CatalogActions } from './catalog'
import { useCommandPaletteOpen } from './registry'
import type { CommandItem } from './types'

const CATALOG_TTL_MS = 60_000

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
        navigate({
          name: 'service',
          stackId: target.stackId,
          serviceId: target.serviceId,
          section: target.section,
        }),
      openStack: (stackId) => navigate({ name: 'stack', stackId }),
      openSite: (site) => {
        window.open(site, '_blank', 'noopener,noreferrer')
      },
      runServiceIntent: (target, action, options) => {
        navigate({
          name: 'service',
          stackId: target.stackId,
          serviceId: target.serviceId,
        })
        requestServiceActionIntent({ ...target, action, confirmed: options?.skipConfirm === true })
      },
      copyText: (value) => navigator.clipboard.writeText(value),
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
