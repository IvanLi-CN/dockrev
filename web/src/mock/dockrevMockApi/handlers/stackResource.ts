import type { ServiceResourceSample, StackDetail, StackResourceLivePayload } from '../../../api'
import { aggregateResourceSamples, aggregateStackSamples } from '../../../pages/stackResourceMonitorHelpers'
import { buildStackResourceSamples } from '../stackResourceSamples'
import {
  nowIso,
  parseResourceWindow,
  type DockrevApiScenario,
  type Fixture,
} from '../shared'

function activeServices(stack: StackDetail) {
  return stack.services.filter((service) => !service.archived)
}

function buildStackServiceSeries(
  stack: StackDetail,
  windowSeconds: number,
  window: string,
  scenario: DockrevApiScenario,
) {
  const services = activeServices(stack)
  if (!services.length) return []
  const stepSeconds =
    window === '7d' ? 60 : window === '30d' ? 300 : window === '24h' ? 300 : undefined
  const staleOffsetMs = scenario === 'stack-detail-resource-monitor-stale' ? -10 * 60 * 1000 : 0
  const baseEndTimeMs = Math.floor((Date.now() + staleOffsetMs) / 30_000) * 30_000
  return services.map((service, index) => {
    if (scenario === 'stack-detail-resource-monitor-empty') {
      return { serviceId: service.id, serviceName: service.name, samples: [] as ServiceResourceSample[] }
    }
    if (scenario === 'stack-detail-resource-monitor-missing-service' && index === services.length - 1) {
      return { serviceId: service.id, serviceName: service.name, samples: [] as ServiceResourceSample[] }
    }
    const endTimeMs =
      scenario === 'stack-detail-resource-monitor-mixed-stale' && index === services.length - 1
        ? baseEndTimeMs - 10 * 60 * 1000
        : baseEndTimeMs
    let samples = buildStackResourceSamples(service.id, service.name, windowSeconds, window, {
      stepSeconds,
      endTimeMs,
    })
    if (scenario === 'stack-detail-resource-monitor-gap' && samples.length > 6) {
      const middle = Math.floor(samples.length / 2)
      samples = samples.filter((_, sampleIndex) => sampleIndex < middle - 1 || sampleIndex > middle + 1)
    }
    return { serviceId: service.id, serviceName: service.name, samples }
  })
}

function buildLivePayload(
  stackId: string,
  services: Array<{ serviceId: string; serviceName: string; samples: ServiceResourceSample[] }>,
  sampledAt: string,
  tick: boolean,
  unavailableServiceIds?: ReadonlySet<string>,
): StackResourceLivePayload | null {
  const liveServices = services.map((service) => {
    if (unavailableServiceIds?.has(service.serviceId)) {
      return { serviceId: service.serviceId, serviceName: service.serviceName, sample: null }
    }
    const latest = service.samples[service.samples.length - 1]
    if (!latest) {
      return { serviceId: service.serviceId, serviceName: service.serviceName, sample: null }
    }
    const previous = service.samples[service.samples.length - 2]
    const intervalSeconds =
      previous && Date.parse(latest.sampledAt) > Date.parse(previous.sampledAt)
        ? (Date.parse(latest.sampledAt) - Date.parse(previous.sampledAt)) / 1000
        : 0
    const delta = (field: keyof ServiceResourceSample) => {
      if (!previous || intervalSeconds <= 0) return 0
      const currentValue = latest[field]
      const previousValue = previous[field]
      if (typeof currentValue !== 'number' || typeof previousValue !== 'number') return 0
      return Math.max(0, (currentValue - previousValue) / intervalSeconds)
    }
    const netRxRate = delta('netRxBytes')
    const netTxRate = delta('netTxBytes')
    const blockReadRate = delta('blockReadBytes')
    const blockWriteRate = delta('blockWriteBytes')
    const sample: ServiceResourceSample = {
      ...latest,
      sampledAt,
      ...(tick
        ? {
            cpuPercent: Number(Math.max(0, latest.cpuPercent + (latest.cpuPercent >= 1 ? 0.2 : 0.1)).toFixed(2)),
            netRxBytes: (latest.netRxBytes ?? 0) + Math.round(netRxRate),
            netTxBytes: (latest.netTxBytes ?? 0) + Math.round(netTxRate),
            blockReadBytes: (latest.blockReadBytes ?? 0) + Math.round(blockReadRate),
            blockWriteBytes: (latest.blockWriteBytes ?? 0) + Math.round(blockWriteRate),
            netRxRateBps: Number(netRxRate.toFixed(2)),
            netTxRateBps: Number(netTxRate.toFixed(2)),
            blockReadRateBps: Number(blockReadRate.toFixed(2)),
            blockWriteRateBps: Number(blockWriteRate.toFixed(2)),
          }
        : {}),
    }
    return { serviceId: service.serviceId, serviceName: service.serviceName, sample }
  })
  const present = liveServices
    .map((service) => service.sample)
    .filter((sample): sample is ServiceResourceSample => Boolean(sample))
  if (!present.length) return null
  return {
    stackId,
    sampledAt,
    sample: aggregateResourceSamples(sampledAt, present),
    services: liveServices,
  }
}

function buildStackSseResponse(
  stack: StackDetail,
  scenario: DockrevApiScenario,
  stackId: string,
): Response {
  if (stack.missing) {
    return sseError(stackId, 'stack_missing')
  }
  if (stack.archived) {
    return sseError(stackId, 'stack_archived')
  }
  const services = buildStackServiceSeries(stack, 60 * 60, '1h', scenario)
  if (!services.length) {
    return sseError(stackId, 'stack_has_no_services')
  }
  const unavailableServiceIds =
    scenario === 'stack-detail-resource-monitor-mixed-stale'
      ? new Set([services[services.length - 1]!.serviceId])
      : undefined
  if (scenario === 'stack-detail-resource-monitor-empty') {
    const sampledAt = nowIso()
    const snapshot = {
      stackId,
      sampledAt,
      sample: null,
      services: activeServices(stack).map((service) => ({
        serviceId: service.id,
        serviceName: service.name,
        sample: null,
      })),
    }
    return new Response(
      `id: 1\nevent: resource_usage_snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`,
      {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'x-accel-buffering': 'no',
        },
      },
    )
  }
  const stale = scenario === 'stack-detail-resource-monitor-stale'
  const latestTimestamp = services
    .flatMap((service) => service.samples)
    .map((sample) => Date.parse(sample.sampledAt))
    .filter((timestamp) => Number.isFinite(timestamp))
    .sort((left, right) => left - right)
    .at(-1)
  const snapshotAt = latestTimestamp != null ? new Date(latestTimestamp).toISOString() : nowIso(stale ? -10 * 60 * 1000 : 0)
  const snapshot = buildLivePayload(stackId, services, snapshotAt, false, unavailableServiceIds)
  if (!snapshot) return sseError(stackId, 'runtime_stats_unavailable')
  const events = [
    `id: 1\nevent: resource_usage_snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`,
  ]
  if (scenario === 'stack-detail-resource-monitor-stream-error') {
    events.push(
      `id: 2\nevent: resource_usage_error\ndata: ${JSON.stringify({ stackId, error: 'runtime_stats_unavailable' })}\n\n`,
    )
  } else {
    const tickAt = new Date(Date.parse(snapshotAt) + 1000).toISOString()
    const tick = buildLivePayload(stackId, services, tickAt, true, unavailableServiceIds)
    if (tick) {
      events.push(`id: 2\nevent: resource_usage_tick\ndata: ${JSON.stringify(tick)}\n\n`)
    }
  }
  return new Response(events.join(''), {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'x-accel-buffering': 'no',
    },
  })
}

function sseError(stackId: string, error: string): Response {
  return new Response(
    `id: 1\nevent: resource_usage_error\ndata: ${JSON.stringify({ stackId, error })}\n\n`,
    {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'x-accel-buffering': 'no',
      },
    },
  )
}

export function handleStackResourceRoutes(args: {
  method: string
  urlPath: string
  url: URL | null
  fixture: Fixture
  scenario: DockrevApiScenario
  json: (data: unknown, init?: ResponseInit) => Response
}): Response | null {
  const { method, urlPath, url, fixture, scenario, json } = args
  const historyMatch = urlPath.match(/^\/api\/stacks\/([^/]+)\/resource-usage\/history$/)
  const eventsMatch = urlPath.match(/^\/api\/stacks\/([^/]+)\/resource-usage\/events$/)
  if (method !== 'GET' || (!historyMatch && !eventsMatch)) return null
  const stackId = decodeURIComponent((historyMatch?.[1] ?? eventsMatch?.[1]) ?? '')
  if (!fixture.settings.resourceMonitor.enabled) {
    return json(
      {
        error: {
          code: 'conflict',
          message: 'resource monitor disabled',
          details: { reason: 'resource_monitor_disabled' },
        },
      },
      { status: 409 },
    )
  }
  const stack = fixture.stackById[stackId]
  if (!stack) {
    return json({ error: { code: 'not_found', message: 'stack not found' } }, { status: 404 })
  }
  if (eventsMatch) {
    return buildStackSseResponse(stack, scenario, stackId)
  }

  const debug = globalThis.__DOCKREV_MOCK_DEBUG__
  if (debug) debug.stackResourceUsageHistoryCalls += 1
  const windowRaw = url?.searchParams.get('window')?.trim() ?? null
  if (windowRaw != null && !['3m', '1h', '24h', '7d', '30d'].includes(windowRaw)) {
    return json(
      { error: { code: 'invalid_argument', message: 'window must be one of 3m/1h/24h/7d/30d' } },
      { status: 400 },
    )
  }
  const parsedWindow = parseResourceWindow(windowRaw)
  if (debug) {
    debug.stackResourceUsageWindowCalls[parsedWindow.window] =
      (debug.stackResourceUsageWindowCalls[parsedWindow.window] ?? 0) + 1
  }
  const generatedAt = nowIso()
  const staleAfterSeconds = Math.max(60, fixture.settings.resourceMonitor.sampleIntervalSeconds * 2)
  if (stack.missing) {
    return json({
      stackId,
      window: parsedWindow.window,
      generatedAt,
      staleAfterSeconds,
      missing: true,
      services: [],
      samples: [],
    })
  }
  const services = buildStackServiceSeries(stack, parsedWindow.seconds, parsedWindow.window, scenario)
  const samples = aggregateStackSamples(services)
  return json({
    stackId,
    window: parsedWindow.window,
    generatedAt,
    staleAfterSeconds,
    missing: false,
    ...(parsedWindow.window === '7d' || parsedWindow.window === '30d'
      ? { resolutionSeconds: parsedWindow.window === '7d' ? 60 : 300 }
      : {}),
    services,
    samples,
  })
}
