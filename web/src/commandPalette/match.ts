import type { CommandItem } from './types'

export function normalizeCommandQuery(raw: string): string {
  return raw.trim().toLowerCase()
}

function tokenScore(haystack: string, token: string): number | null {
  const text = haystack.toLowerCase()
  if (text === token) return 900
  const index = text.indexOf(token)
  if (index < 0) return null
  if (index === 0) return 700
  const boundary = text[index - 1]
  if (boundary === ' ' || boundary === '/' || boundary === ':' || boundary === '-' || boundary === '·') {
    return 500
  }
  return 300 - Math.min(index, 20) * 5
}

/**
 * Score one command against the query. Every whitespace-separated token must
 * match the title or one of the keywords, so extra words narrow the result.
 */
export function scoreCommand(item: CommandItem, query: string): number | null {
  const tokens = normalizeCommandQuery(query).split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return null
  let total = 0
  for (const token of tokens) {
    const titleScore = tokenScore(item.title, token)
    let keywordScore: number | null = null
    for (const keyword of item.keywords ?? []) {
      const score = tokenScore(keyword, token)
      if (score === null) continue
      keywordScore = Math.max(keywordScore ?? 0, score - 120)
    }
    const best = Math.max(titleScore ?? Number.NEGATIVE_INFINITY, keywordScore ?? Number.NEGATIVE_INFINITY)
    if (!Number.isFinite(best)) return null
    total += best
  }
  return total
}

/** Ranked matches: score, then the shorter title, then registration order. */
export function filterCommands(items: readonly CommandItem[], query: string): CommandItem[] {
  const scored: Array<{ item: CommandItem; score: number; order: number }> = []
  items.forEach((item, order) => {
    const score = scoreCommand(item, query)
    if (score === null) return
    scored.push({ item, score, order })
  })
  scored.sort((left, right) => {
    if (right.score !== left.score) return right.score - left.score
    if (left.item.title.length !== right.item.title.length) {
      return left.item.title.length - right.item.title.length
    }
    return left.order - right.order
  })
  return scored.map((entry) => entry.item)
}

/**
 * Moves the cursor by rendered position. Grouping reorders rows against the
 * command list, so stepping by index would jump across the screen at a block
 * boundary while the keyboard promises one row at a time. `order` is the list's
 * own sequence expressed as indices into `items`.
 */
export function nextRenderedIndex(
  items: readonly CommandItem[],
  order: readonly number[],
  from: number,
  delta: 1 | -1,
): number {
  if (order.length === 0) return from
  const start = order.indexOf(from)
  const origin = start < 0 ? (delta === 1 ? -1 : 0) : start
  for (let step = 1; step <= order.length; step += 1) {
    const slot = (((origin + delta * step) % order.length) + order.length) % order.length
    const index = order[slot]
    if (index !== undefined && !items[index]?.disabled) return index
  }
  return from
}

/**
 * First or last enabled row in render order. An all-disabled list still gets a
 * cursor, so the panel can explain why every row is unavailable.
 */
export function edgeRenderedIndex(
  items: readonly CommandItem[],
  order: readonly number[],
  edge: 'first' | 'last',
): number {
  for (let step = 0; step < order.length; step += 1) {
    const slot = edge === 'first' ? step : order.length - 1 - step
    const index = order[slot]
    if (index !== undefined && !items[index]?.disabled) return index
  }
  // All disabled: the edge still decides which end the cursor sits at.
  return (edge === 'last' ? order[order.length - 1] : order[0]) ?? 0
}
