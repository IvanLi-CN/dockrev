import { describe, expect, test } from 'bun:test'

import {
  PUBLIC_NAV_REFRESH_MS,
  createPublicNavigationRefresh,
} from '../src/pages/publicNavigationRefresh'

class FakeEventTarget {
  private readonly target = new EventTarget()

  addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    this.target.addEventListener(type, listener)
  }

  dispatchEvent(event: Event) {
    return this.target.dispatchEvent(event)
  }

  removeEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    this.target.removeEventListener(type, listener)
  }
}

class FakeDocument extends FakeEventTarget {
  visibilityState: DocumentVisibilityState = 'visible'
}

class FakeScheduler {
  delay: number | null = null
  cleared = false
  private callback: (() => void) | null = null

  setInterval = (callback: () => void, delayMs: number) => {
    this.callback = callback
    this.delay = delayMs
    return 1
  }

  clearInterval = () => {
    this.cleared = true
    this.callback = null
  }

  tick() {
    this.callback?.()
  }
}

async function flushAsync() {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

describe('public navigation refresh controller', () => {
  test('polls every 60 seconds only while visible and coalesces focus/visibility bursts', async () => {
    const windowTarget = new FakeEventTarget()
    const documentTarget = new FakeDocument()
    const scheduler = new FakeScheduler()
    let calls = 0
    let release: (() => void) | null = null
    let hold = false

    const controller = createPublicNavigationRefresh({
      documentTarget,
      scheduler,
      windowTarget,
      refresh: async () => {
        calls += 1
        if (hold) {
          const deferred = Promise.withResolvers<void>()
          release = deferred.resolve
          await deferred.promise
        }
      },
    })
    controller.attach()
    expect(PUBLIC_NAV_REFRESH_MS).toBe(60_000)
    expect(scheduler.delay).toBe(PUBLIC_NAV_REFRESH_MS)

    scheduler.tick()
    await flushAsync()
    expect(calls).toBe(1)

    documentTarget.visibilityState = 'hidden'
    scheduler.tick()
    documentTarget.dispatchEvent(new Event('visibilitychange'))
    await flushAsync()
    expect(calls).toBe(1)

    documentTarget.visibilityState = 'visible'
    hold = true
    windowTarget.dispatchEvent(new Event('focus'))
    documentTarget.dispatchEvent(new Event('visibilitychange'))
    await flushAsync()
    expect(calls).toBe(2)

    hold = false
    release?.()
    await flushAsync()
    expect(calls).toBe(3)

    scheduler.tick()
    await flushAsync()
    expect(calls).toBe(4)

    controller.dispose()
    expect(scheduler.cleared).toBe(true)
    scheduler.tick()
    await flushAsync()
    expect(calls).toBe(4)
  })
})
