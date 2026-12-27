import { describe, expect, test } from 'bun:test'
import type { ServiceResourceSample } from '../src/api'
import {
  aggregateLatestStackSamples,
  aggregateStackSamples,
  ensureSeriesRates,
  latestSampleByService,
  mergeIncomingSamplesIntoSeries,
  normalizeStackServiceSeries,
  pruneLiveOutages,
  trimStackSamples,
} from '../src/pages/stackResourceMonitorHelpers'
import { downsampleStackChartServices } from '../src/components/StackResourceStackedChart'

function sample(sampledAt: string, overrides: Partial<ServiceResourceSample> = {}): ServiceResourceSample {
  return {
    sampledAt,
    cpuPercent: 10,
    memUsedBytes: 100,
    memLimitBytes: 200,
    netRxBytes: 1000,
    netTxBytes: 2000,
    blockReadBytes: 300,
    blockWriteBytes: 400,
    pids: 5,
    containerCount: 1,
    ...overrides,
  }
}

describe('stack resource monitor helpers', () => {
  test('aggregates stack totals per timestamp and omits services without a sample', () => {
    const services = [
      {
        serviceId: 'web',
        serviceName: 'web',
        samples: [
          sample('2026-01-01T00:00:00.000Z', { cpuPercent: 10, memUsedBytes: 100, memLimitBytes: 200 }),
          sample('2026-01-01T00:01:00.000Z', {
            cpuPercent: 20,
            memUsedBytes: 120,
            memLimitBytes: 200,
            netRxBytes: 1600,
            netTxBytes: 2600,
            netRxRateBps: 10,
            netTxRateBps: 10,
            blockReadBytes: 500,
            blockWriteBytes: 600,
            blockReadRateBps: 200 / 60,
            blockWriteRateBps: 200 / 60,
            pids: 6,
          }),
        ],
      },
      {
        serviceId: 'worker',
        serviceName: 'worker',
        samples: [
          sample('2026-01-01T00:00:00.000Z', {
            cpuPercent: 5,
            memUsedBytes: 50,
            memLimitBytes: 100,
            netRxBytes: 500,
            netTxBytes: 700,
            blockReadBytes: 100,
            blockWriteBytes: 200,
            pids: 3,
            containerCount: 2,
          }),
        ],
      },
    ]

    const totals = aggregateStackSamples(services)
    expect(totals).toHaveLength(2)
    expect(totals[0]).toMatchObject({
      sampledAt: '2026-01-01T00:00:00.000Z',
      cpuPercent: 15,
      memUsedBytes: 150,
      memLimitBytes: 300,
      netRxBytes: 1500,
      netTxBytes: 2700,
      blockReadBytes: 400,
      blockWriteBytes: 600,
      pids: 8,
      containerCount: 3,
    })
    expect(totals[1]).toMatchObject({
      sampledAt: '2026-01-01T00:01:00.000Z',
      cpuPercent: 20,
      memUsedBytes: 120,
      memLimitBytes: 200,
      netRxBytes: 1600,
      netTxBytes: 2600,
      netRxRateBps: 10,
      netTxRateBps: 10,
      blockReadBytes: 500,
      blockWriteBytes: 600,
      pids: 6,
      containerCount: 1,
    })
    expect(totals[1]?.memUsedBytes).toBe(120)
  })

  test('preserves ordered services with no samples as empty series', () => {
    const series = normalizeStackServiceSeries(
      [
        {
          serviceId: 'worker',
          serviceName: 'worker',
          samples: [sample('2026-01-01T00:00:00.000Z')],
        },
      ],
      [
        { id: 'web', name: 'web' },
        { id: 'worker', name: 'worker' },
      ],
    )
    expect(series.map((item) => item.serviceId)).toEqual(['web', 'worker'])
    expect(series[0]?.samples).toEqual([])
    expect(series[1]?.samples).toHaveLength(1)
    expect(latestSampleByService(series)).toEqual({
      web: null,
      worker: series[1]?.samples[0],
    })
    expect(latestSampleByService(series, new Set(['worker']))).toEqual({
      web: null,
      worker: null,
    })
  })

  test('aggregates latest per-service samples across staggered timestamps', () => {
    const services = [
      {
        serviceId: 'web',
        serviceName: 'web',
        samples: [
          sample('2026-01-01T00:00:00.000Z', {
            cpuPercent: 70,
            memUsedBytes: 100,
            memLimitBytes: 0,
            containerCount: 1,
          }),
        ],
      },
      {
        serviceId: 'worker',
        serviceName: 'worker',
        samples: [
          sample('2026-01-01T00:00:01.000Z', {
            cpuPercent: 45,
            memUsedBytes: 50,
            memLimitBytes: 100,
            containerCount: 2,
          }),
        ],
      },
    ]
    const aggregate = aggregateLatestStackSamples(services)
    expect(aggregate).toMatchObject({
      sampledAt: '2026-01-01T00:00:01.000Z',
      cpuPercent: 115,
      memUsedBytes: 150,
      memLimitBytes: 100,
      containerCount: 3,
    })
    const webOnly = aggregateLatestStackSamples(services, new Set(['worker']))
    expect(webOnly?.cpuPercent).toBe(70)
    expect(webOnly?.memLimitBytes).toBeUndefined()
  })

  test('computes per-series rates only from increasing counters', () => {
    const samples = ensureSeriesRates([
      sample('2026-01-01T00:00:00.000Z', { netRxBytes: 1000, netTxBytes: 2000, blockReadBytes: 300, blockWriteBytes: 400 }),
      sample('2026-01-01T00:01:00.000Z', { netRxBytes: 1600, netTxBytes: 1400, blockReadBytes: 300, blockWriteBytes: 1000 }),
    ])
    expect(samples[0]?.netRxRateBps).toBeUndefined()
    expect(samples[1]?.netRxRateBps).toBe(10)
    expect(samples[1]?.netTxRateBps).toBeUndefined()
    expect(samples[1]?.blockReadRateBps).toBe(0)
    expect(samples[1]?.blockWriteRateBps).toBe(10)
  })

  test('merges incoming tick samples, replaces same timestamp, and trims by window', () => {
    const now = Date.now()
    const t0 = new Date(now - 120_000).toISOString()
    const t1 = new Date(now - 60_000).toISOString()
    const base = [
      {
        serviceId: 'web',
        serviceName: 'web',
        samples: [sample(t0, { cpuPercent: 10 })],
      },
    ]
    const merged = mergeIncomingSamplesIntoSeries(
      base,
      [
        {
          serviceId: 'web',
          serviceName: 'web',
          sample: sample(t0, { cpuPercent: 12 }),
        },
        {
          serviceId: 'web',
          serviceName: 'web',
          sample: sample(t1, { cpuPercent: 20, netRxBytes: 1600 }),
        },
        {
          serviceId: 'worker',
          serviceName: 'worker',
          sample: sample(t1, { cpuPercent: 5 }),
        },
      ],
      3600,
      now,
    )
    expect(merged.map((item) => item.serviceId)).toEqual(['web', 'worker'])
    expect(merged[0]?.samples.map((item) => item.cpuPercent)).toEqual([12, 20])
    expect(merged[0]?.samples[1]?.netRxRateBps).toBe(10)
    expect(merged[1]?.samples).toHaveLength(1)
    expect(trimStackSamples(base[0]!.samples, 1, now)).toEqual([])

    const trimmed = mergeIncomingSamplesIntoSeries(
      [
        {
          serviceId: 'web',
          serviceName: 'web',
          samples: [
            sample(new Date(now - 120_000).toISOString(), { cpuPercent: 1 }),
            sample(new Date(now - 60_000).toISOString(), { cpuPercent: 2 }),
          ],
        },
      ],
      [
        {
          serviceId: 'web',
          serviceName: 'web',
          sample: sample(new Date(now - 30_000).toISOString(), { cpuPercent: 3 }),
        },
      ],
      90,
      now,
    )
    expect(trimmed[0]?.samples.map((item) => item.cpuPercent)).toEqual([2, 3])
    const boundary = mergeIncomingSamplesIntoSeries(
      [
        {
          serviceId: 'web',
          serviceName: 'web',
          samples: [sample(new Date(now - 90_000).toISOString(), { cpuPercent: 4 })],
        },
      ],
      [],
      90,
      now,
    )
    expect(boundary[0]?.samples).toHaveLength(1)
    const oldIncoming = mergeIncomingSamplesIntoSeries(
      [],
      [
        {
          serviceId: 'web',
          serviceName: 'web',
          sample: sample(new Date(now - 120_000).toISOString(), { cpuPercent: 5 }),
        },
      ],
      90,
      now,
    )
    expect(oldIncoming[0]?.samples).toEqual([])
  })

  test('computes rates from pre-cutoff samples consistently for batched and single incoming samples', () => {
    const now = Date.now()
    const oldAt = new Date(now - 10_000).toISOString()
    const firstAt = new Date(now - 4_000).toISOString()
    const secondAt = new Date(now - 3_000).toISOString()
    const existing = [
      {
        serviceId: 'web',
        serviceName: 'web',
        samples: [sample(oldAt, { netRxBytes: 1000 })],
      },
    ]
    const firstEntry = {
      serviceId: 'web',
      serviceName: 'web',
      sample: sample(firstAt, { netRxBytes: 1500 }),
    }
    const secondEntry = {
      serviceId: 'web',
      serviceName: 'web',
      sample: sample(secondAt, { netRxBytes: 1700 }),
    }
    const batched = mergeIncomingSamplesIntoSeries(existing, [firstEntry, secondEntry], 5, now)
    const single = mergeIncomingSamplesIntoSeries(existing, [firstEntry], 5, now)
    expect(batched[0]?.samples[0]?.netRxRateBps).toBeCloseTo(500 / 6, 5)
    expect(single[0]?.samples[0]?.netRxRateBps).toBeCloseTo(500 / 6, 5)
  })

  test('fills rates on retained existing samples when an earlier sample is inserted', () => {
    const now = Date.UTC(2026, 0, 1, 0, 0, 0)
    const earlier = new Date(now - 60_000).toISOString()
    const later = new Date(now - 30_000).toISOString()
    const merged = mergeIncomingSamplesIntoSeries(
      [
        {
          serviceId: 'web',
          serviceName: 'web',
          samples: [sample(later, { netRxBytes: 1600 })],
        },
      ],
      [
        {
          serviceId: 'web',
          serviceName: 'web',
          sample: sample(earlier, { netRxBytes: 1000 }),
        },
      ],
      3600,
      now,
    )
    expect(merged[0]?.samples).toHaveLength(2)
    expect(merged[0]?.samples[1]?.netRxRateBps).toBe(20)
  })

  test('recomputes rates on an existing sample when an inserted sample changes its predecessor', () => {
    const now = Date.UTC(2026, 0, 1, 0, 0, 0)
    const first = new Date(now - 60_000).toISOString()
    const middle = new Date(now - 30_000).toISOString()
    const last = new Date(now).toISOString()
    const merged = mergeIncomingSamplesIntoSeries(
      [
        {
          serviceId: 'web',
          serviceName: 'web',
          samples: [
            sample(first, { netRxBytes: 1000 }),
            sample(last, { netRxBytes: 2000, netRxRateBps: 100 / 60 }),
          ],
        },
      ],
      [
        {
          serviceId: 'web',
          serviceName: 'web',
          sample: sample(middle, { netRxBytes: 1300 }),
        },
      ],
      3600,
      now,
    )
    expect(merged[0]?.samples).toHaveLength(3)
    expect(merged[0]?.samples[2]?.netRxRateBps).toBeCloseTo(700 / 30, 5)
  })

  test('preserves stored rates for existing samples whose predecessor is unchanged', () => {
    const now = Date.UTC(2026, 0, 1, 0, 10, 0)
    const first = new Date(now - 240_000).toISOString()
    const second = new Date(now - 180_000).toISOString()
    const third = new Date(now - 120_000).toISOString()
    const fourth = new Date(now - 60_000).toISOString()
    const merged = mergeIncomingSamplesIntoSeries(
      [
        {
          serviceId: 'web',
          serviceName: 'web',
          samples: [
            sample(first, { netRxBytes: 1000, netRxRateBps: 10 }),
            sample(second, { netRxBytes: 900, netRxRateBps: 10 }),
          ],
        },
      ],
      [
        { serviceId: 'web', serviceName: 'web', sample: sample(third, { netRxBytes: 1700 }) },
        { serviceId: 'web', serviceName: 'web', sample: sample(fourth, { netRxBytes: 1800 }) },
      ],
      3600,
      now,
    )
    expect(merged[0]?.samples.map((item) => item.sampledAt)).toEqual([first, second, third, fourth])
    expect(merged[0]?.samples[1]?.netRxRateBps).toBe(10)
  })

  test('prunes closed outages outside the live window while keeping open outages', () => {
    const outages = [
      { serviceId: 'web', start: 0, end: 10 },
      { serviceId: 'web', start: 100, end: 110 },
      { serviceId: 'worker', start: 90, end: 120 },
    ]
    expect(pruneLiveOutages(outages, 100, { web: 100, worker: 90 })).toEqual([
      { serviceId: 'web', start: 100, end: 110 },
      { serviceId: 'worker', start: 90, end: 120 },
    ])
  })

  test('downsamples aggregated windows on a shared timestamp grid', () => {
    const start = Date.UTC(2026, 0, 1)
    const fullSamples = Array.from({ length: 1000 }, (_, index) =>
      sample(new Date(start + index * 60_000).toISOString(), { cpuPercent: index }),
    )
    const sparseSamples = fullSamples.filter((_, index) => index % 2 === 0)
    const downsampled = downsampleStackChartServices([
      { serviceId: 'full', serviceName: 'full', samples: fullSamples },
      { serviceId: 'sparse', serviceName: 'sparse', samples: sparseSamples },
    ])
    expect(downsampled[0]!.samples.length).toBeLessThanOrEqual(480)
    expect(downsampled[1]!.samples.length).toBeGreaterThan(0)
    const fullTimes = new Set(downsampled[0]!.samples.map((item) => item.sampledAt))
    const sparseTimes = new Set(downsampled[1]!.samples.map((item) => item.sampledAt))
    for (const timestamp of sparseTimes) expect(fullTimes.has(timestamp)).toBe(true)
    const sparseOriginalTimes = new Set(sparseSamples.map((item) => item.sampledAt))
    const aligned = Array.from(fullTimes).filter((timestamp) => sparseOriginalTimes.has(timestamp))
    expect(aligned.length).toBeGreaterThan(0)
    for (const timestamp of aligned) expect(sparseTimes.has(timestamp)).toBe(true)
  })

  test('retains gap boundary timestamps while downsampling aggregated windows', () => {
    const start = Date.UTC(2026, 0, 1)
    const fullSamples = Array.from({ length: 1000 }, (_, index) =>
      sample(new Date(start + index * 60_000).toISOString(), { cpuPercent: index }),
    )
    const boundary = Date.parse(fullSamples[503]!.sampledAt)
    const downsampled = downsampleStackChartServices(
      [{ serviceId: 'full', serviceName: 'full', samples: fullSamples }],
      [boundary],
    )
    const retainedTimes = new Set(downsampled[0]!.samples.map((item) => Date.parse(item.sampledAt)))
    expect(retainedTimes.has(boundary)).toBe(true)
  })

  test('keeps retained history timestamps stable as live samples append', () => {
    const start = Date.UTC(2026, 0, 1)
    const samples = Array.from({ length: 959 }, (_, index) =>
      sample(new Date(start + index * 1_000).toISOString(), { cpuPercent: index }),
    )
    const first = downsampleStackChartServices(
      [{ serviceId: 'web', serviceName: 'web', samples }],
      undefined,
      10_000,
    )
    const appended = [
      ...samples,
      sample(new Date(start + 959_000).toISOString(), { cpuPercent: 959 }),
    ]
    const second = downsampleStackChartServices(
      [{ serviceId: 'web', serviceName: 'web', samples: appended }],
      undefined,
      10_000,
    )
    const firstTimes = first[0]!.samples.map((item) => item.sampledAt)
    const secondTimes = new Set(second[0]!.samples.map((item) => item.sampledAt))
    const oldLast = samples[samples.length - 1]!.sampledAt
    const stable = firstTimes.filter((timestamp) => timestamp !== oldLast)
    expect(stable.length).toBeGreaterThan(0)
    for (const timestamp of stable) expect(secondTimes.has(timestamp)).toBe(true)
  })
})
