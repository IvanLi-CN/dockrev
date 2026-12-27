import type {
  ServiceResourceSample,
  StackMonitoringServiceSeries,
  StackResourceHistoryService,
} from '../api'

export type StackServiceSampleEntry = {
  serviceId: string
  serviceName: string
  sample: ServiceResourceSample
}

export type StackServiceOutage = {
  serviceId: string
  start: number
  end: number
}

const MAX_LIVE_OUTAGES = 500

export function findLastOutageIndex(outages: StackServiceOutage[], serviceId: string): number {
  for (let index = outages.length - 1; index >= 0; index -= 1) {
    if (outages[index]!.serviceId === serviceId) return index
  }
  return -1
}

export function pruneLiveOutages(
  outages: StackServiceOutage[],
  cutoff: number,
  openStarts: Record<string, number>,
): StackServiceOutage[] {
  let changed = false
  const filtered = outages.filter((outage) => {
    const keep =
      openStarts[outage.serviceId] === outage.start || outage.end >= cutoff
    if (!keep) changed = true
    return keep
  })
  if (!changed && filtered.length <= MAX_LIVE_OUTAGES) return outages
  const bounded = filtered.length > MAX_LIVE_OUTAGES
    ? filtered.slice(filtered.length - MAX_LIVE_OUTAGES)
    : filtered
  return bounded.length === outages.length && bounded.every((item, index) => item === outages[index])
    ? outages
    : bounded
}

function parseTs(value: string | null | undefined): number | null {
  if (!value) return null
  const ts = Date.parse(value)
  return Number.isFinite(ts) ? ts : null
}

export function sortDedupeSamples(samples: ServiceResourceSample[]): ServiceResourceSample[] {
  const byTime = new Map<number, ServiceResourceSample>()
  for (const sample of samples) {
    const ts = parseTs(sample.sampledAt)
    if (ts == null) continue
    byTime.set(ts, sample)
  }
  return Array.from(byTime.entries())
    .sort(([left], [right]) => left - right)
    .map(([, sample]) => sample)
}

export function trimStackSamples(
  samples: ServiceResourceSample[],
  windowSeconds: number,
  now = Date.now(),
): ServiceResourceSample[] {
  if (!samples.length) return []
  const cutoff = now - Math.max(0, windowSeconds) * 1000
  return sortDedupeSamples(
    samples.filter((sample) => {
      const ts = parseTs(sample.sampledAt)
      return ts != null && ts >= cutoff
    }),
  )
}

function counterRate(previous: number | null | undefined, next: number | null | undefined, seconds: number): number | null {
  if (previous == null || next == null || !Number.isFinite(previous) || !Number.isFinite(next)) return null
  if (next < previous || !Number.isFinite(seconds) || seconds <= 0) return null
  return (next - previous) / seconds
}

export function fillSampleRates(
  previous: ServiceResourceSample | null,
  sample: ServiceResourceSample,
): ServiceResourceSample {
  if (!previous) return { ...sample }
  const previousTs = parseTs(previous.sampledAt)
  const currentTs = parseTs(sample.sampledAt)
  if (previousTs == null || currentTs == null || currentTs <= previousTs) return { ...sample }
  const seconds = (currentTs - previousTs) / 1000
  const next = { ...sample }
  if (next.netRxRateBps == null) {
    const rate = counterRate(previous.netRxBytes, sample.netRxBytes, seconds)
    if (rate != null) next.netRxRateBps = rate
  }
  if (next.netTxRateBps == null) {
    const rate = counterRate(previous.netTxBytes, sample.netTxBytes, seconds)
    if (rate != null) next.netTxRateBps = rate
  }
  if (next.blockReadRateBps == null) {
    const rate = counterRate(previous.blockReadBytes, sample.blockReadBytes, seconds)
    if (rate != null) next.blockReadRateBps = rate
  }
  if (next.blockWriteRateBps == null) {
    const rate = counterRate(previous.blockWriteBytes, sample.blockWriteBytes, seconds)
    if (rate != null) next.blockWriteRateBps = rate
  }
  return next
}

export function ensureSeriesRates(samples: ServiceResourceSample[]): ServiceResourceSample[] {
  const sorted = sortDedupeSamples(samples)
  const out: ServiceResourceSample[] = []
  let previous: ServiceResourceSample | null = null
  for (const sample of sorted) {
    const next = fillSampleRates(previous, sample)
    out.push(next)
    previous = next
  }
  return out
}

export function normalizeStackServiceSeries(
  services: Array<StackResourceHistoryService | StackMonitoringServiceSeries>,
  serviceOrder?: Array<{ id: string; name: string }>,
  windowSeconds?: number,
  now = Date.now(),
): StackMonitoringServiceSeries[] {
  const byId = new Map<string, StackMonitoringServiceSeries>()
  for (const service of services) {
    const existing = byId.get(service.serviceId)
    if (existing) {
      existing.samples = ensureSeriesRates([...existing.samples, ...service.samples])
      if (!existing.serviceName && service.serviceName) existing.serviceName = service.serviceName
      continue
    }
    byId.set(service.serviceId, {
      serviceId: service.serviceId,
      serviceName: service.serviceName,
      samples: ensureSeriesRates(service.samples),
    })
  }
  const ordered: StackMonitoringServiceSeries[] = []
  const seen = new Set<string>()
  for (const service of serviceOrder ?? []) {
    const series = byId.get(service.id)
    if (series) {
      ordered.push({
        ...series,
        serviceName: series.serviceName || service.name,
        samples: windowSeconds == null ? series.samples : trimStackSamples(series.samples, windowSeconds, now),
      })
      seen.add(service.id)
    } else {
      ordered.push({
        serviceId: service.id,
        serviceName: service.name,
        samples: [],
      })
      seen.add(service.id)
    }
  }
  for (const series of byId.values()) {
    if (seen.has(series.serviceId)) continue
    ordered.push({
      ...series,
      samples: windowSeconds == null ? series.samples : trimStackSamples(series.samples, windowSeconds, now),
    })
  }
  return ordered
}

export function mergeIncomingSamplesIntoSeries(
  series: StackMonitoringServiceSeries[],
  incoming: StackServiceSampleEntry[],
  windowSeconds: number,
  now = Date.now(),
): StackMonitoringServiceSeries[] {
  const cutoff = now - Math.max(0, windowSeconds) * 1000
  const items = series.slice()
  let changed = false
  const indexById = new Map<string, number>()
  items.forEach((item, index) => indexById.set(item.serviceId, index))

  const groups = new Map<string, StackServiceSampleEntry[]>()
  for (const entry of incoming) {
    const group = groups.get(entry.serviceId)
    if (group) group.push(entry)
    else groups.set(entry.serviceId, [entry])
  }

  for (const [serviceId, entries] of groups) {
    const index = indexById.get(serviceId)
    const existing = index == null ? null : items[index]!
    const serviceName = existing?.serviceName || entries[0]?.serviceName || serviceId
    const incomingByTs = new Map<number, StackServiceSampleEntry>()
    for (const entry of entries) {
      const ts = parseTs(entry.sample.sampledAt)
      if (ts != null) incomingByTs.set(ts, entry)
    }
    if (!existing && incomingByTs.size === 0) {
      const empty: StackMonitoringServiceSeries = { serviceId, serviceName, samples: [] }
      indexById.set(serviceId, items.length)
      items.push(empty)
      changed = true
      continue
    }
    if (incomingByTs.size === 0) {
      if (existing && existing.serviceName !== serviceName) {
        items[index!] = { ...existing, serviceName }
        changed = true
      }
      continue
    }

    const incomingSorted = Array.from(incomingByTs.entries()).sort(([left], [right]) => left - right)
    const existingSamples = existing?.samples ?? []
    const last = existingSamples.length ? existingSamples[existingSamples.length - 1]! : null
    const lastTs = last ? parseTs(last.sampledAt) : null
    const onlyIncoming = incomingSorted.length === 1 ? incomingSorted[0]! : null
    let nextSamples: ServiceResourceSample[]

    if (onlyIncoming && last && lastTs != null && onlyIncoming[0] > lastTs) {
      const nextSample = fillSampleRates(last, onlyIncoming[1].sample)
      nextSamples = trimFrontByCutoff(existingSamples.concat(nextSample), cutoff)
    } else {
      nextSamples = mergeSortedSamples(existingSamples, incomingSorted, cutoff)
    }

    if (index == null) {
      indexById.set(serviceId, items.length)
      items.push({ serviceId, serviceName, samples: nextSamples })
      changed = true
    } else if (existing && (existing.serviceName !== serviceName || nextSamples !== existing.samples)) {
      items[index] = { ...existing, serviceName, samples: nextSamples }
      changed = true
    }
  }
  const trimmed = items.map((item) => {
    const samples = trimFrontByCutoff(item.samples, cutoff)
    if (samples === item.samples) return item
    changed = true
    return { ...item, samples }
  })
  return changed ? trimmed : series
}

export function alignSeriesToOrder(
  series: StackMonitoringServiceSeries[],
  order: Array<{ id: string; name: string }>,
): StackMonitoringServiceSeries[] {
  const byId = new Map(series.map((item) => [item.serviceId, item]))
  return order.map((service) => byId.get(service.id) ?? {
    serviceId: service.id,
    serviceName: service.name,
    samples: [],
  })
}

export function mergeLiveRefIntoSeries(
  series: StackMonitoringServiceSeries[],
  live: Record<string, ServiceResourceSample[]>,
  windowSeconds: number,
  now: number,
): StackMonitoringServiceSeries[] {
  const incoming: StackServiceSampleEntry[] = []
  for (const item of series) {
    const samples = live[item.serviceId]
    if (!samples?.length) continue
    for (const sample of samples) {
      incoming.push({
        serviceId: item.serviceId,
        serviceName: item.serviceName,
        sample,
      })
    }
  }
  return mergeIncomingSamplesIntoSeries(series, incoming, windowSeconds, now)
}

function trimFrontByCutoff(
  samples: ServiceResourceSample[],
  cutoff: number,
): ServiceResourceSample[] {
  if (!samples.length) return samples
  const firstTs = parseTs(samples[0]!.sampledAt)
  if (firstTs == null || firstTs >= cutoff) return samples
  let low = 0
  let high = samples.length
  while (low < high) {
    const middle = (low + high) >>> 1
    const ts = parseTs(samples[middle]!.sampledAt)
    if (ts != null && ts < cutoff) low = middle + 1
    else high = middle
  }
  return low >= samples.length ? [] : samples.slice(low)
}

function mergeSortedSamples(
  existing: ServiceResourceSample[],
  incoming: Array<[number, StackServiceSampleEntry]>,
  cutoff: number,
): ServiceResourceSample[] {
  const out: ServiceResourceSample[] = []
  let existingIndex = 0
  let incomingIndex = 0
  let previous: ServiceResourceSample | null = null
  let previousWasIncoming = false
  while (existingIndex < existing.length || incomingIndex < incoming.length) {
    const existingTs = existingIndex < existing.length
      ? parseTs(existing[existingIndex]!.sampledAt)
      : null
    const incomingTs = incomingIndex < incoming.length ? incoming[incomingIndex]![0] : null
    if (existingIndex < existing.length && existingTs == null) {
      existingIndex += 1
      continue
    }
    if (existingTs != null && (incomingTs == null || existingTs < incomingTs)) {
      const sample = existing[existingIndex]!
      existingIndex += 1
      if (existingTs < cutoff) {
        previous = sample
        previousWasIncoming = false
        continue
      }
      const sampleForRates = { ...sample }
      if (previousWasIncoming) {
        delete sampleForRates.netRxRateBps
        delete sampleForRates.netTxRateBps
        delete sampleForRates.blockReadRateBps
        delete sampleForRates.blockWriteRateBps
      }
      const nextSample = fillSampleRates(previous, sampleForRates)
      out.push(nextSample)
      previous = nextSample
      previousWasIncoming = false
      continue
    }
    if (incomingTs != null && (existingTs == null || incomingTs < existingTs)) {
      const entry = incoming[incomingIndex]![1]
      incomingIndex += 1
      if (incomingTs < cutoff) {
        previous = entry.sample
        previousWasIncoming = true
        continue
      }
      const nextSample = fillSampleRates(previous, entry.sample)
      out.push(nextSample)
      previous = nextSample
      previousWasIncoming = true
      continue
    }
    if (incomingTs == null) break
    const entry = incoming[incomingIndex]![1]
    existingIndex += 1
    incomingIndex += 1
    if (incomingTs < cutoff) {
      previous = entry.sample
      previousWasIncoming = true
      continue
    }
    const nextSample = fillSampleRates(previous, entry.sample)
    out.push(nextSample)
    previous = nextSample
    previousWasIncoming = true
  }
  return out
}

function addOptU64(target: number | null, value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return target
  return (target ?? 0) + value
}

function addOptF64(target: number | null, value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return target
  return (target ?? 0) + value
}

export function aggregateResourceSamples(
  sampledAt: string,
  samples: ServiceResourceSample[],
): ServiceResourceSample {
  let cpuPercent = 0
  let memUsed: number | null = null
  let memLimit: number | null = null
  let netRxBytes: number | null = null
  let netTxBytes: number | null = null
  let netRxRate: number | null = null
  let netTxRate: number | null = null
  let blockReadBytes: number | null = null
  let blockWriteBytes: number | null = null
  let blockReadRate: number | null = null
  let blockWriteRate: number | null = null
  let pids: number | null = null
  let containerCount = 0
  for (const sample of samples) {
    cpuPercent += Number.isFinite(sample.cpuPercent) ? sample.cpuPercent : 0
    containerCount += Number.isFinite(sample.containerCount) ? sample.containerCount : 0
    memUsed = addOptU64(memUsed, sample.memUsedBytes)
    if (sample.memLimitBytes != null && sample.memLimitBytes > 0) {
      memLimit = addOptU64(memLimit, sample.memLimitBytes)
    }
    netRxBytes = addOptU64(netRxBytes, sample.netRxBytes)
    netTxBytes = addOptU64(netTxBytes, sample.netTxBytes)
    netRxRate = addOptF64(netRxRate, sample.netRxRateBps)
    netTxRate = addOptF64(netTxRate, sample.netTxRateBps)
    blockReadBytes = addOptU64(blockReadBytes, sample.blockReadBytes)
    blockWriteBytes = addOptU64(blockWriteBytes, sample.blockWriteBytes)
    blockReadRate = addOptF64(blockReadRate, sample.blockReadRateBps)
    blockWriteRate = addOptF64(blockWriteRate, sample.blockWriteRateBps)
    pids = addOptU64(pids, sample.pids)
  }
  return {
    sampledAt,
    cpuPercent,
    ...(memUsed != null ? { memUsedBytes: memUsed } : {}),
    ...(memLimit != null ? { memLimitBytes: memLimit } : {}),
    ...(netRxBytes != null ? { netRxBytes } : {}),
    ...(netTxBytes != null ? { netTxBytes } : {}),
    ...(netRxRate != null ? { netRxRateBps: netRxRate } : {}),
    ...(netTxRate != null ? { netTxRateBps: netTxRate } : {}),
    ...(blockReadBytes != null ? { blockReadBytes } : {}),
    ...(blockWriteBytes != null ? { blockWriteBytes } : {}),
    ...(blockReadRate != null ? { blockReadRateBps: blockReadRate } : {}),
    ...(blockWriteRate != null ? { blockWriteRateBps: blockWriteRate } : {}),
    ...(pids != null ? { pids } : {}),
    containerCount,
  }
}

export function aggregateStackSamples(
  services: StackMonitoringServiceSeries[],
): ServiceResourceSample[] {
  const byTime = new Map<number, { sampledAt: string; samples: ServiceResourceSample[] }>()
  for (const service of services) {
    for (const sample of service.samples) {
      const ts = parseTs(sample.sampledAt)
      if (ts == null) continue
      const bucket = byTime.get(ts)
      if (bucket) {
        bucket.samples.push(sample)
      } else {
        byTime.set(ts, { sampledAt: sample.sampledAt, samples: [sample] })
      }
    }
  }
  return Array.from(byTime.entries())
    .sort(([left], [right]) => left - right)
    .map(([, bucket]) => aggregateResourceSamples(bucket.sampledAt, bucket.samples))
}

export function aggregateLatestStackSamples(
  services: StackMonitoringServiceSeries[],
  excludedIds?: ReadonlySet<string>,
): ServiceResourceSample | null {
  const latestSamples: ServiceResourceSample[] = []
  let latestTs = Number.NEGATIVE_INFINITY
  for (const service of services) {
    if (excludedIds?.has(service.serviceId)) continue
    const latest = service.samples[service.samples.length - 1]
    if (!latest) continue
    const ts = parseTs(latest.sampledAt)
    if (ts == null) continue
    latestSamples.push(latest)
    if (ts > latestTs) latestTs = ts
  }
  if (!latestSamples.length || !Number.isFinite(latestTs)) return null
  return aggregateResourceSamples(new Date(latestTs).toISOString(), latestSamples)
}

export function latestSampleByService(
  services: StackMonitoringServiceSeries[],
  unavailableIds?: ReadonlySet<string>,
): Record<string, ServiceResourceSample | null> {
  const out: Record<string, ServiceResourceSample | null> = {}
  for (const service of services) {
    if (unavailableIds?.has(service.serviceId)) {
      out[service.serviceId] = null
      continue
    }
    const latest = service.samples.length ? service.samples[service.samples.length - 1] : null
    out[service.serviceId] = latest ?? null
  }
  return out
}
