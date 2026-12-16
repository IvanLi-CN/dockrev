import { beforeEach, describe, expect, test } from 'bun:test'

import {
  SERVICE_ACTION_INTENT_TTL_MS,
  SERVICE_ACTION_INTENT_EVENT,
  clearServiceActionIntent,
  peekServiceActionIntent,
  requestServiceActionIntent,
} from '../src/serviceActionIntent'

const INTENT_KEY = 'dockrev:service:action-intent'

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

const dispatched: Event[] = []

beforeEach(() => {
  const sessionStorage = memoryStorage()
  dispatched.length = 0
  ;(globalThis as { window?: unknown }).window = {
    dispatchEvent: (event: Event) => {
      dispatched.push(event)
      return true
    },
    sessionStorage,
  }
  clearServiceActionIntent()
})

function storeIntent(value: Record<string, unknown>) {
  window.sessionStorage.setItem(INTENT_KEY, JSON.stringify(value))
}

function readStoredIntent(): unknown {
  const raw = window.sessionStorage.getItem(INTENT_KEY)
  return raw === null ? null : JSON.parse(raw)
}

describe('service action intent', () => {
  test('a queued intent is only readable by the service it names', () => {
    requestServiceActionIntent({ stackId: 'stack-a', serviceId: 'svc-a', action: 'update', confirmed: true })

    expect(peekServiceActionIntent('svc-b')).toBeNull()
    expect(peekServiceActionIntent('svc-a')).toEqual({ action: 'update', confirmed: true })
  })

  test('a queued intent is stamped with its creation time', () => {
    requestServiceActionIntent({ stackId: 'stack-a', serviceId: 'svc-a', action: 'preview' })

    expect(readStoredIntent()).toMatchObject({ action: 'preview', serviceId: 'svc-a' })
    const stored = readStoredIntent() as { createdAt?: unknown }
    expect(typeof stored.createdAt).toBe('number')
  })

  test('delivers the intent as an event for a page that is already mounted', () => {
    requestServiceActionIntent({ stackId: 'stack-a', serviceId: 'svc-a', action: 'rollback', confirmed: true })

    expect(dispatched).toHaveLength(1)
    const event = dispatched[0] as CustomEvent
    expect(event.type).toBe(SERVICE_ACTION_INTENT_EVENT)
    expect(event.detail).toEqual({
      stackId: 'stack-a',
      serviceId: 'svc-a',
      action: 'rollback',
      confirmed: true,
    })
  })

  test('clearing drops the intent, and an unknown action is ignored', () => {
    requestServiceActionIntent({ stackId: 'stack-a', serviceId: 'svc-a', action: 'update' })
    expect(peekServiceActionIntent('svc-a')).not.toBeNull()

    clearServiceActionIntent()
    expect(peekServiceActionIntent('svc-a')).toBeNull()

    storeIntent({ stackId: 'stack-a', serviceId: 'svc-a', action: 'destroy', createdAt: Date.now() })
    expect(peekServiceActionIntent('svc-a')).toBeNull()
    expect(readStoredIntent()).toBeNull()
  })

  test('an intent older than the navigation window is dropped instead of firing later', () => {
    storeIntent({
      stackId: 'stack-a',
      serviceId: 'svc-a',
      action: 'rollback',
      confirmed: true,
      createdAt: Date.now() - SERVICE_ACTION_INTENT_TTL_MS - 1,
    })

    expect(peekServiceActionIntent('svc-a')).toBeNull()
    expect(readStoredIntent()).toBeNull()
  })

  test('an intent stamped ahead of the clock is dropped, not treated as fresh', () => {
    storeIntent({
      stackId: 'stack-a',
      serviceId: 'svc-a',
      action: 'update',
      confirmed: true,
      createdAt: Date.now() + SERVICE_ACTION_INTENT_TTL_MS,
    })

    expect(peekServiceActionIntent('svc-a')).toBeNull()
    expect(readStoredIntent()).toBeNull()
  })
})
