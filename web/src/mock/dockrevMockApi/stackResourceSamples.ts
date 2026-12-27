import type { ServiceResourceSample } from '../../api'
import { hashString } from './shared'

type StackServiceProfile = {
  cpuBase: number
  cpuBurst: number
  memBaseMiB: number
  memLimitMiB: number
  memDriftMiB: number
  pids: number
  netRxBase: number
  netTxBase: number
  netRxBurst: number
  netTxBurst: number
  blockReadBase: number
  blockWriteBase: number
  blockReadBurst: number
  blockWriteBurst: number
  burstPeriodSeconds: number
  burstDurationSeconds: number
  burstChance: number
}

const MiB = 1024 * 1024
const FIXED_COUNTER_ORIGIN_MS = Date.UTC(2026, 0, 1)

const PROFILES: Record<string, StackServiceProfile> = {
  web: {
    cpuBase: 4.5,
    cpuBurst: 18,
    memBaseMiB: 190,
    memLimitMiB: 512,
    memDriftMiB: 8,
    pids: 14,
    netRxBase: 18_000,
    netTxBase: 7_500,
    netRxBurst: 520_000,
    netTxBurst: 150_000,
    blockReadBase: 1_200,
    blockWriteBase: 2_000,
    blockReadBurst: 55_000,
    blockWriteBurst: 85_000,
    burstPeriodSeconds: 9 * 60,
    burstDurationSeconds: 90,
    burstChance: 0.65,
  },
  api: {
    cpuBase: 7.5,
    cpuBurst: 14,
    memBaseMiB: 320,
    memLimitMiB: 1024,
    memDriftMiB: 12,
    pids: 20,
    netRxBase: 26_000,
    netTxBase: 14_000,
    netRxBurst: 190_000,
    netTxBurst: 110_000,
    blockReadBase: 2_000,
    blockWriteBase: 6_000,
    blockReadBurst: 65_000,
    blockWriteBurst: 110_000,
    burstPeriodSeconds: 12 * 60,
    burstDurationSeconds: 120,
    burstChance: 0.55,
  },
  worker: {
    cpuBase: 2.2,
    cpuBurst: 28,
    memBaseMiB: 128,
    memLimitMiB: 512,
    memDriftMiB: 5,
    pids: 11,
    netRxBase: 2_500,
    netTxBase: 1_800,
    netRxBurst: 28_000,
    netTxBurst: 22_000,
    blockReadBase: 800,
    blockWriteBase: 1_200,
    blockReadBurst: 120_000,
    blockWriteBurst: 320_000,
    burstPeriodSeconds: 18 * 60,
    burstDurationSeconds: 180,
    burstChance: 0.5,
  },
  database: {
    cpuBase: 6,
    cpuBurst: 16,
    memBaseMiB: 420,
    memLimitMiB: 1536,
    memDriftMiB: 20,
    pids: 18,
    netRxBase: 12_000,
    netTxBase: 9_000,
    netRxBurst: 75_000,
    netTxBurst: 60_000,
    blockReadBase: 5_000,
    blockWriteBase: 12_000,
    blockReadBurst: 140_000,
    blockWriteBurst: 260_000,
    burstPeriodSeconds: 15 * 60,
    burstDurationSeconds: 120,
    burstChance: 0.5,
  },
  observability: {
    cpuBase: 4.5,
    cpuBurst: 12,
    memBaseMiB: 240,
    memLimitMiB: 1024,
    memDriftMiB: 14,
    pids: 16,
    netRxBase: 10_000,
    netTxBase: 8_000,
    netRxBurst: 95_000,
    netTxBurst: 70_000,
    blockReadBase: 4_000,
    blockWriteBase: 9_000,
    blockReadBurst: 90_000,
    blockWriteBurst: 150_000,
    burstPeriodSeconds: 14 * 60,
    burstDurationSeconds: 120,
    burstChance: 0.45,
  },
  generic: {
    cpuBase: 3.5,
    cpuBurst: 12,
    memBaseMiB: 160,
    memLimitMiB: 512,
    memDriftMiB: 6,
    pids: 12,
    netRxBase: 6_000,
    netTxBase: 4_500,
    netRxBurst: 70_000,
    netTxBurst: 50_000,
    blockReadBase: 1_500,
    blockWriteBase: 2_500,
    blockReadBurst: 45_000,
    blockWriteBurst: 70_000,
    burstPeriodSeconds: 15 * 60,
    burstDurationSeconds: 120,
    burstChance: 0.4,
  },
}

function resolveProfile(serviceId: string, serviceName: string): StackServiceProfile {
  const name = `${serviceName} ${serviceId}`.toLowerCase()
  if (/(worker|cron|job|queue|consumer)/.test(name)) return PROFILES.worker!
  if (/(web|frontend|nginx|caddy|ui|portal)/.test(name)) return PROFILES.web!
  if (/(postgres|mysql|maria|mongo|redis|database|\bdb\b)/.test(name)) return PROFILES.database!
  if (/(prometheus|loki|grafana|alertmanager|exporter|monitor)/.test(name)) return PROFILES.observability!
  if (/(api|backend|server|gateway)/.test(name)) return PROFILES.api!
  return PROFILES.generic!
}

function hash01(seed: number): number {
  let x = seed | 0
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b)
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b)
  x ^= x >>> 16
  return (x >>> 0) / 0xffffffff
}

function smoothNoise(seed: number, position: number): number {
  const bucket = Math.floor(position)
  const fraction = position - bucket
  const eased = fraction * fraction * (3 - 2 * fraction)
  const left = hash01(seed + Math.imul(bucket, 374761393))
  const right = hash01(seed + Math.imul(bucket + 1, 374761393))
  return left + (right - left) * eased
}

function dayFactor(timestampMs: number): number {
  const date = new Date(timestampMs)
  const hour = date.getUTCHours() + date.getUTCMinutes() / 60
  const daylight = Math.max(0, Math.sin(((hour - 6) / 24) * Math.PI * 2))
  return 0.68 + 0.32 * daylight
}

function burstIntensity(seed: number, timestampMs: number, profile: StackServiceProfile): number {
  const timestampSeconds = timestampMs / 1000
  const bucket = Math.floor(timestampSeconds / profile.burstPeriodSeconds)
  const eventSeed = seed + Math.imul(bucket, 7919)
  if (hash01(eventSeed) > profile.burstChance) return 0
  const offset =
    hash01(eventSeed + 17) * Math.max(1, profile.burstPeriodSeconds - profile.burstDurationSeconds)
  const start = bucket * profile.burstPeriodSeconds + offset
  if (timestampSeconds < start || timestampSeconds > start + profile.burstDurationSeconds) return 0
  const progress = (timestampSeconds - start) / profile.burstDurationSeconds
  const envelope = Math.min(1, progress / 0.2, (1 - progress) / 0.25)
  const amplitude = 0.6 + hash01(eventSeed + 31) * 0.4
  return Math.max(0, Math.min(1, envelope)) * amplitude
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

type CounterRates = {
  netRx: number
  netTx: number
  blockRead: number
  blockWrite: number
}

const ZERO_COUNTER_RATES: CounterRates = { netRx: 0, netTx: 0, blockRead: 0, blockWrite: 0 }
const DAY_MS = 24 * 60 * 60 * 1000
const COUNTER_DAY_GRID_MS = 30 * 1000
const COUNTER_DAY_GRID_COUNT = Math.floor(DAY_MS / COUNTER_DAY_GRID_MS)
const COUNTER_REMAINDER_STEP_MS = 5 * 1000

function addRates(left: CounterRates, right: CounterRates): CounterRates {
  return {
    netRx: left.netRx + right.netRx,
    netTx: left.netTx + right.netTx,
    blockRead: left.blockRead + right.blockRead,
    blockWrite: left.blockWrite + right.blockWrite,
  }
}

function sampleFactorsAt(
  timestampMs: number,
  seed: number,
  profile: StackServiceProfile,
  variant: number,
) {
  const day = dayFactor(timestampMs)
  const variation = 0.85 + 0.3 * smoothNoise(seed + 11, timestampMs / 300_000)
  const burst = burstIntensity(seed + 23, timestampMs, profile)
  return {
    day,
    variation,
    burst,
    rates: {
      netRx: Math.max(
        0,
        profile.netRxBase * variant * day * variation + burst * profile.netRxBurst * day,
      ),
      netTx: Math.max(
        0,
        profile.netTxBase * variant * day * variation + burst * profile.netTxBurst * day,
      ),
      blockRead: Math.max(
        0,
        profile.blockReadBase * variant * day * variation + burst * profile.blockReadBurst * day,
      ),
      blockWrite: Math.max(
        0,
        profile.blockWriteBase * variant * day * variation + burst * profile.blockWriteBurst * day,
      ),
    },
  }
}

function ratesAt(
  timestampMs: number,
  seed: number,
  profile: StackServiceProfile,
  variant: number,
): CounterRates {
  return sampleFactorsAt(timestampMs, seed, profile, variant).rates
}

function integrateRates(
  startMs: number,
  endMs: number,
  seed: number,
  profile: StackServiceProfile,
  variant: number,
  stepMs: number,
): CounterRates {
  if (endMs <= startMs) return { ...ZERO_COUNTER_RATES }
  let cursor = startMs
  let previous = ratesAt(cursor, seed, profile, variant)
  let total = { ...ZERO_COUNTER_RATES }
  while (cursor < endMs) {
    const next = Math.min(endMs, cursor + stepMs)
    const current = ratesAt(next, seed, profile, variant)
    const seconds = (next - cursor) / 1000
    total = {
      netRx: total.netRx + ((previous.netRx + current.netRx) / 2) * seconds,
      netTx: total.netTx + ((previous.netTx + current.netTx) / 2) * seconds,
      blockRead: total.blockRead + ((previous.blockRead + current.blockRead) / 2) * seconds,
      blockWrite: total.blockWrite + ((previous.blockWrite + current.blockWrite) / 2) * seconds,
    }
    previous = current
    cursor = next
  }
  return total
}

type CounterDayCache = {
  dayCheckpoints: CounterRates[]
  dayPrefixes: Map<number, CounterRates[]>
}

const counterCacheByService = new Map<string, CounterDayCache>()
const MAX_DAY_PREFIX_CACHE = 4

function getCounterCache(serviceId: string, serviceName: string): CounterDayCache {
  const key = `${serviceId}:${serviceName}`
  let cache = counterCacheByService.get(key)
  if (!cache) {
    cache = { dayCheckpoints: [{ ...ZERO_COUNTER_RATES }], dayPrefixes: new Map() }
    counterCacheByService.set(key, cache)
  }
  return cache
}

function ensureDayCheckpoints(
  cache: CounterDayCache,
  dayIndex: number,
  seed: number,
  profile: StackServiceProfile,
  variant: number,
) {
  while (cache.dayCheckpoints.length <= dayIndex) {
    const day = cache.dayCheckpoints.length - 1
    const previous = cache.dayCheckpoints[day]!
    const total = walkDayGrid(day, seed, profile, variant)
    cache.dayCheckpoints.push(addRates(previous, total))
  }
}

function walkDayGrid(
  dayIndex: number,
  seed: number,
  profile: StackServiceProfile,
  variant: number,
  visit?: (index: number, cumulative: CounterRates) => void,
): CounterRates {
  const dayStart = FIXED_COUNTER_ORIGIN_MS + dayIndex * DAY_MS
  let netRx = 0
  let netTx = 0
  let blockRead = 0
  let blockWrite = 0
  visit?.(0, { ...ZERO_COUNTER_RATES })
  let previous = ratesAt(dayStart, seed, profile, variant)
  for (let index = 1; index <= COUNTER_DAY_GRID_COUNT; index += 1) {
    const nextTime = dayStart + index * COUNTER_DAY_GRID_MS
    const current = ratesAt(nextTime, seed, profile, variant)
    const seconds = COUNTER_DAY_GRID_MS / 1000
    netRx += ((previous.netRx + current.netRx) / 2) * seconds
    netTx += ((previous.netTx + current.netTx) / 2) * seconds
    blockRead += ((previous.blockRead + current.blockRead) / 2) * seconds
    blockWrite += ((previous.blockWrite + current.blockWrite) / 2) * seconds
    visit?.(index, { netRx, netTx, blockRead, blockWrite })
    previous = current
  }
  return { netRx, netTx, blockRead, blockWrite }
}

function getDayPrefix(
  cache: CounterDayCache,
  dayIndex: number,
  seed: number,
  profile: StackServiceProfile,
  variant: number,
): CounterRates[] {
  const cached = cache.dayPrefixes.get(dayIndex)
  if (cached) {
    cache.dayPrefixes.delete(dayIndex)
    cache.dayPrefixes.set(dayIndex, cached)
    return cached
  }
  const series: CounterRates[] = new Array(COUNTER_DAY_GRID_COUNT + 1)
  walkDayGrid(dayIndex, seed, profile, variant, (index, cumulative) => {
    series[index] = cumulative
  })
  cache.dayPrefixes.set(dayIndex, series)
  if (cache.dayPrefixes.size > MAX_DAY_PREFIX_CACHE) {
    const oldest = cache.dayPrefixes.keys().next().value
    if (oldest != null) cache.dayPrefixes.delete(oldest)
  }
  return series
}

function counterAt(
  timestampMs: number,
  cache: CounterDayCache,
  seed: number,
  profile: StackServiceProfile,
  variant: number,
): CounterRates {
  if (timestampMs <= FIXED_COUNTER_ORIGIN_MS) return { ...ZERO_COUNTER_RATES }
  const dayIndex = Math.floor((timestampMs - FIXED_COUNTER_ORIGIN_MS) / DAY_MS)
  ensureDayCheckpoints(cache, dayIndex, seed, profile, variant)
  const dayStart = FIXED_COUNTER_ORIGIN_MS + dayIndex * DAY_MS
  const offset = timestampMs - dayStart
  const gridIndex = Math.min(COUNTER_DAY_GRID_COUNT, Math.floor(offset / COUNTER_DAY_GRID_MS))
  const gridTime = dayStart + gridIndex * COUNTER_DAY_GRID_MS
  const remainder =
    timestampMs > gridTime
      ? integrateRates(gridTime, timestampMs, seed, profile, variant, COUNTER_REMAINDER_STEP_MS)
      : { ...ZERO_COUNTER_RATES }
  const prefix = getDayPrefix(cache, dayIndex, seed, profile, variant)[gridIndex]!
  const base = cache.dayCheckpoints[dayIndex]!
  return addRates(addRates(base, prefix), remainder)
}

/**
 * Realistic stack monitoring fixture: mostly idle baselines with short traffic
 * or batch bursts, stable memory/PIDs, and cumulative counters whose derived
 * rates stay consistent across time windows.
 */
export function buildStackResourceSamples(
  serviceId: string,
  serviceName: string,
  seconds: number,
  window: string,
  options: { stepSeconds?: number; endTimeMs?: number } = {},
): ServiceResourceSample[] {
  const stepSeconds =
    options.stepSeconds ??
    (window === '24h' || window === '7d' ? 60 : window === '30d' ? 300 : 30)
  const points = Math.max(2, Math.floor(seconds / stepSeconds))
  const endTimeMs = options.endTimeMs ?? Date.now()
  const startTimeMs = endTimeMs - points * stepSeconds * 1000
  const seed = hashString(`${serviceId}:${serviceName}`)
  const profile = resolveProfile(serviceId, serviceName)
  const variant = 0.9 + hash01(seed) * 0.2
  const memBase = profile.memBaseMiB * (0.9 + hash01(seed + 1) * 0.2) * MiB
  const memLimit = profile.memLimitMiB * MiB
  const pidsBase = Math.max(2, Math.round(profile.pids * (0.9 + hash01(seed + 2) * 0.2)))

  const out: ServiceResourceSample[] = []
  const counterCache = getCounterCache(serviceId, serviceName)

  for (let index = 0; index <= points; index += 1) {
    const timestampMs = startTimeMs + index * stepSeconds * 1000
    const { day, variation, burst, rates } = sampleFactorsAt(timestampMs, seed, profile, variant)
    const cpu = clamp(profile.cpuBase * variant * day * variation + burst * profile.cpuBurst * day, 0, 100)
    const memUsed = Math.max(
      32 * MiB,
      Math.round(
        memBase +
          (smoothNoise(seed + 37, timestampMs / 900_000) - 0.5) * profile.memDriftMiB * MiB +
          burst * 2 * MiB,
      ),
    )
    const pids = pidsBase + (burst > 0.35 ? 1 : 0)
    const counter = counterAt(timestampMs, counterCache, seed, profile, variant)
    const netRx = Math.round(counter.netRx)
    const netTx = Math.round(counter.netTx)
    const blockRead = Math.round(counter.blockRead)
    const blockWrite = Math.round(counter.blockWrite)

    out.push({
      sampledAt: new Date(timestampMs).toISOString(),
      cpuPercent: Number(cpu.toFixed(2)),
      memUsedBytes: memUsed,
      memLimitBytes: memLimit,
      netRxBytes: netRx,
      netTxBytes: netTx,
      netRxRateBps: Number(rates.netRx.toFixed(2)),
      netTxRateBps: Number(rates.netTx.toFixed(2)),
      blockReadBytes: blockRead,
      blockWriteBytes: blockWrite,
      blockReadRateBps: Number(rates.blockRead.toFixed(2)),
      blockWriteRateBps: Number(rates.blockWrite.toFixed(2)),
      pids,
      containerCount: 1,
    })
  }

  return out
}
