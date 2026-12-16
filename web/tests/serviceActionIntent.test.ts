import { beforeEach, describe, expect, test } from 'bun:test'

import {
  clearServiceActionIntent,
  peekServiceActionIntent,
  requestServiceActionIntent,
} from '../src/serviceActionIntent'

function memoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    get length() {
      return map.size
    },
    removeItem: (key) => {
      map.delete(key)
    },
    setItem: (key, value) => {
      map.set(key, value)
    },
  } as unknown as Storage
}

beforeEach(() => {
  const sessionStorage = memoryStorage()
  ;(globalThis as { window?: unknown }).window = { dispatchEvent: () => true, sessionStorage }
  clearServiceActionIntent()
})

describe('service action intent', () => {
  test('a queued intent is only readable by the service it names', () => {
    requestServiceActionIntent({ stackId: 'stack-a', serviceId: 'svc-a', action: 'update', confirmed: true })

    expect(peekServiceActionIntent('svc-b')).toBeNull()
    expect(peekServiceActionIntent('svc-a')).toEqual({ action: 'update', confirmed: true })
  })

  test('clearing drops the intent, and an unknown action is ignored', () => {
    clearServiceActionIntent()
    expect(peekServiceActionIntent('svc-a')).toBeNull()

    window.sessionStorage.setItem(
      'dockrev:service:action-intent',
      JSON.stringify({ stackId: 'stack-a', serviceId: 'svc-a', action: 'destroy' }),
    )
    expect(peekServiceActionIntent('svc-a')).toBeNull()
  })
})
