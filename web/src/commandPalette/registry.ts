import { useEffect, useSyncExternalStore } from 'react'
import type { CommandItem, CommandQueryProvider } from './types'

type Registration = {
  items: readonly CommandItem[]
  query: CommandQueryProvider | null
}

const EMPTY_ITEMS: readonly CommandItem[] = []
const EMPTY_QUERY: readonly CommandQueryProvider[] = []

const registrations = new Map<string, Registration>()
const commandListeners = new Set<() => void>()

let itemsSnapshot: readonly CommandItem[] = EMPTY_ITEMS
let querySnapshot: readonly CommandQueryProvider[] = EMPTY_QUERY

function rebuildCommands() {
  const items: CommandItem[] = []
  const query: CommandQueryProvider[] = []
  for (const registration of registrations.values()) {
    for (const item of registration.items) items.push(item)
    if (registration.query) query.push(registration.query)
  }
  itemsSnapshot = items.length === 0 ? EMPTY_ITEMS : items
  querySnapshot = query.length === 0 ? EMPTY_QUERY : query
  for (const listener of commandListeners) listener()
}

function subscribeCommands(listener: () => void) {
  commandListeners.add(listener)
  return () => {
    commandListeners.delete(listener)
  }
}

/**
 * Register the commands one surface owns. The returned disposer is the effect
 * cleanup, so unmounting a page removes its commands instead of leaving dead
 * entries in the palette.
 */
export function registerCommands(
  owner: string,
  input: { items?: readonly CommandItem[]; query?: CommandQueryProvider },
): () => void {
  const registration: Registration = { items: input.items ?? EMPTY_ITEMS, query: input.query ?? null }
  registrations.set(owner, registration)
  rebuildCommands()
  return () => {
    // A stale disposer (React StrictMode, fast re-registration) must not remove
    // the registration that replaced it.
    if (registrations.get(owner) !== registration) return
    registrations.delete(owner)
    rebuildCommands()
  }
}

export function useCommands(): readonly CommandItem[] {
  return useSyncExternalStore(subscribeCommands, () => itemsSnapshot, () => EMPTY_ITEMS)
}

/** Current commands, for tests and non-React callers. */
export function readRegisteredCommands(): readonly CommandItem[] {
  return itemsSnapshot
}

/**
 * Own a set of commands for as long as the calling component is mounted.
 * Pass a memoized list: identity changes re-register the commands.
 */
export function useRegisterCommands(
  owner: string,
  items: readonly CommandItem[],
  query?: CommandQueryProvider,
) {
  useEffect(() => registerCommands(owner, { items, query }), [owner, items, query])
}

export function useCommandQueryProviders(): readonly CommandQueryProvider[] {
  return useSyncExternalStore(subscribeCommands, () => querySnapshot, () => EMPTY_QUERY)
}

let openState = false
const openListeners = new Set<() => void>()

function setOpenState(next: boolean) {
  if (openState === next) return
  openState = next
  for (const listener of openListeners) listener()
}

function subscribeOpen(listener: () => void) {
  openListeners.add(listener)
  return () => {
    openListeners.delete(listener)
  }
}

export function openCommandPalette() {
  setOpenState(true)
}

export function closeCommandPalette() {
  setOpenState(false)
}

export function toggleCommandPalette() {
  setOpenState(!openState)
}

export function isCommandPaletteOpen(): boolean {
  return openState
}

export function useCommandPaletteOpen(): boolean {
  return useSyncExternalStore(subscribeOpen, () => openState, () => false)
}
