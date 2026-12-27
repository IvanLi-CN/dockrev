import { describe, expect, test } from 'bun:test'
import { buildStackResourceSamples } from '../src/mock/dockrevMockApi/stackResourceSamples'

describe('stack resource mock samples', () => {
  test('derives cumulative counter deltas from the same rate series', () => {
    const endTimeMs = Date.UTC(2026, 11, 22, 12, 0, 0)
    const samples = buildStackResourceSamples('svc-web', 'web', 180, '3m', {
      stepSeconds: 30,
      endTimeMs,
    })
    expect(samples.length).toBe(7)
    for (let index = 1; index < samples.length; index += 1) {
      const previous = samples[index - 1]!
      const current = samples[index]!
      const seconds = (Date.parse(current.sampledAt) - Date.parse(previous.sampledAt)) / 1000
      expect(seconds).toBeGreaterThan(0)
      for (const [counter, rate] of [
        ['netRxBytes', 'netRxRateBps'],
        ['netTxBytes', 'netTxRateBps'],
        ['blockReadBytes', 'blockReadRateBps'],
        ['blockWriteBytes', 'blockWriteRateBps'],
      ] as const) {
        const previousCounter = previous[counter] ?? 0
        const currentCounter = current[counter] ?? 0
        expect(currentCounter).toBeGreaterThanOrEqual(previousCounter)
        const expectedRate = ((previous[rate] ?? 0) + (current[rate] ?? 0)) / 2
        const actualRate = (currentCounter - previousCounter) / seconds
        expect(Math.abs(actualRate - expectedRate)).toBeLessThan(0.05)
      }
    }
  })

  test('keeps cumulative counters consistent across time windows at the same timestamp', () => {
    const endTimeMs = Date.UTC(2026, 11, 22, 12, 0, 0)
    const windows = [
      { seconds: 180, window: '3m' },
      { seconds: 3600, window: '1h' },
      { seconds: 86_400, window: '24h' },
      { seconds: 7 * 86_400, window: '7d' },
      { seconds: 30 * 86_400, window: '30d' },
    ]
    const counters = windows.map(({ seconds, window }) => {
      const samples = buildStackResourceSamples('svc-web', 'web', seconds, window, { endTimeMs })
      const last = samples[samples.length - 1]!
      expect(last.sampledAt).toBe(new Date(endTimeMs).toISOString())
      return {
        netRxBytes: last.netRxBytes,
        netTxBytes: last.netTxBytes,
        blockReadBytes: last.blockReadBytes,
        blockWriteBytes: last.blockWriteBytes,
      }
    })
    for (const entry of counters.slice(1)) expect(entry).toEqual(counters[0])
  })

  test('uses minute cadence for 24h samples', () => {
    const endTimeMs = Date.UTC(2026, 11, 22, 12, 0, 0)
    const samples = buildStackResourceSamples('svc-web', 'web', 86_400, '24h', { endTimeMs })
    expect(samples.length).toBe(1441)
    expect(Date.parse(samples[1]!.sampledAt) - Date.parse(samples[0]!.sampledAt)).toBe(60_000)
  })
})
