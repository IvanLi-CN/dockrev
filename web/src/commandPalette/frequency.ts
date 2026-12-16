/**
 * Use counts per command kind, shared across services, so a list can order its
 * rows by what this operator actually runs. Counts decay with a half-life: a
 * habit that stops gets overtaken instead of pinning a row forever.
 */
const STORAGE_KEY = 'dockrev:command-usage'

export const COMMAND_USAGE_HALF_LIFE_MS = 30 * 24 * 60 * 60 * 1000

type UsageEntry = { uses: number; at: number }

let cache: Record<string, UsageEntry> | null = null

function storage(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function isEntry(value: unknown): value is UsageEntry {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as Partial<UsageEntry>
  return (
    typeof entry.uses === 'number' &&
    Number.isFinite(entry.uses) &&
    typeof entry.at === 'number' &&
    // JSON has no Infinity, but 1e999 parses to it: an infinite stamp would make
    // the elapsed time zero for good and pin the count at its current value.
    Number.isFinite(entry.at)
  )
}

function parseStored(): Record<string, UsageEntry> {
  const parsed: Record<string, UsageEntry> = {}
  const raw = storage()?.getItem(STORAGE_KEY)
  if (!raw) return parsed
  try {
    const decoded: unknown = JSON.parse(raw)
    if (typeof decoded === 'object' && decoded !== null) {
      for (const [key, value] of Object.entries(decoded)) {
        if (isEntry(value)) parsed[key] = value
      }
    }
  } catch {
    return {}
  }
  return parsed
}

function readAll(): Record<string, UsageEntry> {
  if (cache) return cache
  const parsed = parseStored()
  cache = parsed
  return cache
}

/**
 * Newest entry per kind across this tab's cache and what is stored. Another tab
 * persists the whole map, so recording from a stale cache would erase its kinds.
 */
function readMerged(): Record<string, UsageEntry> {
  const merged = parseStored()
  for (const [key, entry] of Object.entries(readAll())) {
    const other = merged[key]
    if (!other || entry.at >= other.at) merged[key] = entry
  }
  return merged
}

function writeAll(next: Record<string, UsageEntry>) {
  cache = next
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // A full or blocked storage only costs the ranking its memory, not the palette.
  }
}

function decayFactor(elapsedMs: number): number {
  return 2 ** (-elapsedMs / COMMAND_USAGE_HALF_LIFE_MS)
}

/** Fold the elapsed decay into the stored count, then add one use. */
export function recordCommandUse(key: string, now: number = Date.now()) {
  const all = readMerged()
  const previous = all[key]
  // A clock that steps backwards would make the exponent positive and multiply
  // the count instead of decaying it; the stored stamp stays monotonic because
  // the cross-tab merge picks the newer entry by it.
  const at = previous ? Math.max(now, previous.at) : now
  const uses = previous ? previous.uses * decayFactor(at - previous.at) : 0
  writeAll({ ...all, [key]: { uses: uses + 1, at } })
}

/** Current scores, decayed to `now`. Missing kinds score 0. */
export function commandUsageScores(now: number = Date.now()): Record<string, number> {
  // Merged, not the tab cache: another tab's uses have to reach this ordering
  // without a reload.
  const all = readMerged()
  const scores: Record<string, number> = {}
  for (const [key, entry] of Object.entries(all)) {
    scores[key] = entry.uses * decayFactor(Math.max(0, now - entry.at))
  }
  return scores
}

/**
 * Give never-used kinds a virtual starting count, so a cold list is not
 * alphabetical. Seeded once per kind and then left alone: it decays like a real
 * use, so an untouched action loses its head start within a half-life or two.
 */
export function seedCommandUsage(weights: Readonly<Record<string, number>>, now: number = Date.now()) {
  // Merged for the same reason as recording: writing a stale map back would
  // erase the kinds another tab recorded since this one cached.
  const all = readMerged()
  const next = { ...all }
  let changed = false
  for (const [key, uses] of Object.entries(weights)) {
    if (next[key] || uses <= 0) continue
    next[key] = { uses, at: now }
    changed = true
  }
  if (changed) writeAll(next)
}

export function clearCommandUsage() {
  writeAll({})
}
