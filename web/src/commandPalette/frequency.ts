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
  return typeof entry.uses === 'number' && Number.isFinite(entry.uses) && typeof entry.at === 'number'
}

function readAll(): Record<string, UsageEntry> {
  if (cache) return cache
  const raw = storage()?.getItem(STORAGE_KEY)
  let parsed: Record<string, UsageEntry> = {}
  if (raw) {
    try {
      const decoded: unknown = JSON.parse(raw)
      if (typeof decoded === 'object' && decoded !== null) {
        for (const [key, value] of Object.entries(decoded)) {
          if (isEntry(value)) parsed[key] = value
        }
      }
    } catch {
      parsed = {}
    }
  }
  cache = parsed
  return cache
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
  const all = readAll()
  const previous = all[key]
  const uses = previous ? previous.uses * decayFactor(now - previous.at) : 0
  writeAll({ ...all, [key]: { uses: uses + 1, at: now } })
}

/** Current scores, decayed to `now`. Missing kinds score 0. */
export function commandUsageScores(now: number = Date.now()): Record<string, number> {
  const all = readAll()
  const scores: Record<string, number> = {}
  for (const [key, entry] of Object.entries(all)) {
    scores[key] = entry.uses * decayFactor(now - entry.at)
  }
  return scores
}

/**
 * Give never-used kinds a virtual starting count, so a cold list is not
 * alphabetical. Seeded once per kind and then left alone: it decays like a real
 * use, so an untouched action loses its head start within a half-life or two.
 */
export function seedCommandUsage(weights: Readonly<Record<string, number>>, now: number = Date.now()) {
  const all = readAll()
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
