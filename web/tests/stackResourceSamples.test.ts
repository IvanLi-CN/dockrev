import { describe, expect, test } from 'bun:test'
import { buildStackResourceSamples } from '../src/mock/dockrevMockApi/stackResourceSamples'

describe('stack resource mock samples', () => {
  test('derives cumulative counter deltas from the same rate series', () => {
    const samples = buildStackResourceSamples('svc-web', 'web', 180, '3m', {
      stepSeconds: 30,
      endTimeMs: Date.UTC(2026, 11, 22, 12, 0, 0),
    })
    expect(samples.length).toBeGreaterThan(2)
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
        expect(Math.abs(actualRate - expectedRate)).toBeLessThan(Math.max(1, expectedRate * 0.001))
      }
    }
  })
})
