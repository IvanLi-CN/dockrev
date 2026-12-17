import { parseRoute } from '../routes'
import type { CommandItem } from './types'

/**
 * Whether a tail is one of the router's own addresses.
 *
 * A leading slash alone does not say "internal": a service homepage may be a
 * same-origin relative path such as `/docs`, which is a real destination. The
 * route table decides -- `/services/stk_…/svc_…/versions` parses as a service
 * route, `/docs` parses as nothing.
 */
function isAppRoute(hint: string): boolean {
  return hint.startsWith('/') && parseRoute(hint).name !== 'not-found'
}

/**
 * What a row shows on its right, or null for nothing.
 *
 * An app route is never a tail. It is internal navigation, it says nothing
 * about what the row does, and `/services/stk_…/svc_…/versions` is wider than
 * the title it pushes out. Producers still pass hrefs to compare locations;
 * dropping them here, once, means no page can put a path back on screen.
 */
export function rowTail(item: CommandItem): string | null {
  if (item.disabled) return item.disabledReason ?? '当前不可用'
  if (!item.hint || isAppRoute(item.hint)) return null
  return item.hint
}
