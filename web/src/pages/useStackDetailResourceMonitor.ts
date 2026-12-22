import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  getStackResourceUsageHistory,
  newStackResourceUsageEventsSource,
  type ServiceResourceSample,
  type ServiceResourceUsageWindow,
  type StackDetail,
  type StackMonitoringServiceSeries,
  type StackMonitoringSnapshot,
  type StackResourceLivePayload,
} from '../api'
import type { AsyncDataTrigger } from '../asyncData'
import type { StackDetailSection } from '../routes'
import { isMonitorDisabledError } from './serviceDetailMonitorHelpers'
import { RESOURCE_WINDOW_SECONDS } from './useServiceDetailResourceMonitor'
import {
  aggregateStackSamples,
  latestSampleByService,
  mergeIncomingSamplesIntoSeries,
  normalizeStackServiceSeries,
  trimStackSamples,
  type StackServiceSampleEntry,
} from './stackResourceMonitorHelpers'

export type StackResourceStreamState = 'idle' | 'connecting' | 'live' | 'reconnecting'

export type StackResourceMonitorPanelState = {
  windowKey: ServiceResourceUsageWindow
  services: StackMonitoringServiceSeries[]
  samples: ServiceResourceSample[]
  historySamples: ServiceResourceSample[]
  historyLoading: boolean
  historyLoaded: boolean
  historyTrigger: AsyncDataTrigger
  historyError: string | null
  monitorDisabled: boolean
  streamState: StackResourceStreamState
  streamError: string | null
  isPageVisible: boolean
  readonly: boolean
  isOnline: boolean
  staleAfterSeconds: number
  onWindowChange: (windowKey: ServiceResourceUsageWindow) => void
  onRetry: () => void
}

export type StackResourceMonitorSummary = {
  latestByService: Record<string, ServiceResourceSample | null>
  aggregate: ServiceResourceSample | null
  dataServiceCount: number
  noDataServiceCount: number
  stale: boolean
  summaryError: string | null
}

export type StackDetailResourceMonitorController = {
  panel: StackResourceMonitorPanelState
  summary: StackResourceMonitorSummary
  monitoringSnapshot: StackMonitoringSnapshot | null
}

const SSE_BACKOFF_MS = [1000, 2000, 5000]
const SUMMARY_WINDOW: ServiceResourceUsageWindow = '1h'
const TERMINAL_STACK_STREAM_ERRORS: Record<string, true> = {
  stack_missing: true,
  stack_archived: true,
  stack_has_no_services: true,
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function mergeLiveRefIntoSeries(
  series: StackMonitoringServiceSeries[],
  live: Record<string, ServiceResourceSample[]>,
  windowSeconds: number,
): StackMonitoringServiceSeries[] {
  let out = series
  for (const item of series) {
    const samples = live[item.serviceId]
    if (!samples?.length) continue
    out = mergeIncomingSamplesIntoSeries(
      out,
      samples.map((sample) => ({
        serviceId: item.serviceId,
        serviceName: item.serviceName,
        sample,
      })),
      windowSeconds,
    )
  }
  return out
}

function alignSeriesToOrder(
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

function clearSeriesSamples(
  series: StackMonitoringServiceSeries[],
  serviceIds: ReadonlySet<string>,
): StackMonitoringServiceSeries[] {
  return series.map((item) =>
    serviceIds.has(item.serviceId) ? { ...item, samples: [] } : item,
  )
}

export function useStackDetailResourceMonitor(props: {
  stackId: string
  stack: StackDetail | null
  section: StackDetailSection
  readonly?: boolean
  isOnline?: boolean
  initialSnapshot?: StackMonitoringSnapshot | null
}): StackDetailResourceMonitorController {
  const {
    stackId,
    stack,
    section,
    readonly = false,
    isOnline = true,
    initialSnapshot = null,
  } = props

  const initialWindow = initialSnapshot?.windowKey ?? SUMMARY_WINDOW
  const [windowKey, setWindowKey] = useState<ServiceResourceUsageWindow>(initialWindow)
  const [panelServices, setPanelServices] = useState<StackMonitoringServiceSeries[]>([])
  const [historySamples, setHistorySamples] = useState<ServiceResourceSample[]>([])
  const [summaryServices, setSummaryServices] = useState<StackMonitoringServiceSeries[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const [summaryLoaded, setSummaryLoaded] = useState(false)
  const [historyTrigger, setHistoryTrigger] = useState<AsyncDataTrigger>('background')
  const [historyReloadTick, setHistoryReloadTick] = useState(0)
  const [streamRefreshTick, setStreamRefreshTick] = useState(0)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [summaryError, setSummaryError] = useState<string | null>(null)
  const [monitorDisabled, setMonitorDisabled] = useState(initialSnapshot?.monitorDisabled === true)
  const [monitorAvailabilityKnown, setMonitorAvailabilityKnown] = useState(initialSnapshot != null)
  const [staleAfterSeconds, setStaleAfterSeconds] = useState(initialSnapshot?.staleAfterSeconds ?? 60)
  const [streamState, setStreamState] = useState<StackResourceStreamState>('idle')
  const [streamError, setStreamError] = useState<string | null>(null)
  const [stale, setStale] = useState(false)
  const [isPageVisible, setIsPageVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible',
  )

  const sectionActive = section !== 'settings'
  const serviceOrder = useMemo(
    () =>
      (stack?.services ?? [])
        .filter((service) => !service.archived)
        .map((service) => ({ id: service.id, name: service.name })),
    [stack],
  )
  const serviceOrderKey = serviceOrder.map((service) => service.id).join('|')
  const serviceOrderRef = useRef(serviceOrder)
  serviceOrderRef.current = serviceOrder
  const stackMissing = Boolean(stack?.missing)
  const stackArchived = Boolean(stack?.archived)
  const stackMissingRef = useRef(stackMissing)
  stackMissingRef.current = stackMissing
  const isOnlineRef = useRef(isOnline)
  isOnlineRef.current = isOnline
  const monitorDisabledFromSnapshotRef = useRef(false)

  const liveSamplesRef = useRef<Record<string, ServiceResourceSample[]>>({})
  const windowKeyRef = useRef(windowKey)
  windowKeyRef.current = windowKey
  const panelRequestIdRef = useRef(0)
  const summaryRequestIdRef = useRef(0)
  const stackIdRef = useRef(stackId)
  stackIdRef.current = stackId
  const previousPageVisibilityRef = useRef(isPageVisible)
  const previousSectionActiveRef = useRef(sectionActive)

  useEffect(() => {
    liveSamplesRef.current = {}
    panelRequestIdRef.current += 1
    summaryRequestIdRef.current += 1
    setWindowKey(SUMMARY_WINDOW)
    setPanelServices([])
    setHistorySamples([])
    setSummaryServices([])
    setSummaryLoaded(false)
    setHistoryLoaded(false)
    setHistoryLoading(false)
    setHistoryError(null)
    setSummaryError(null)
    setMonitorDisabled(false)
    setMonitorAvailabilityKnown(false)
    setStreamError(null)
    setStreamState('idle')
  }, [stackId])

  useEffect(() => {
    if (!initialSnapshot) return
    const snapshotWindow = initialSnapshot.windowKey
    const nextServices = normalizeStackServiceSeries(
      initialSnapshot.services ?? [],
      serviceOrderRef.current,
      RESOURCE_WINDOW_SECONDS[snapshotWindow],
    )
    const nextSummary = normalizeStackServiceSeries(
      initialSnapshot.services ?? [],
      serviceOrderRef.current,
      RESOURCE_WINDOW_SECONDS[SUMMARY_WINDOW],
    )
    setWindowKey(snapshotWindow)
    setPanelServices(nextServices)
    setHistorySamples(trimStackSamples(initialSnapshot.samples ?? [], RESOURCE_WINDOW_SECONDS[snapshotWindow]))
    setSummaryServices(nextSummary)
    setSummaryLoaded(true)
    setHistoryLoaded(nextServices.length > 0 || initialSnapshot.monitorDisabled === true)
    setHistoryLoading(false)
    const snapshotDisabled = initialSnapshot.monitorDisabled === true
    monitorDisabledFromSnapshotRef.current = snapshotDisabled
    setMonitorDisabled(isOnlineRef.current ? false : snapshotDisabled)
    setMonitorAvailabilityKnown(isOnlineRef.current ? false : true)
    setStaleAfterSeconds(initialSnapshot.staleAfterSeconds ?? 60)
    setHistoryError(null)
    setSummaryError(null)
    setStreamError(null)
    setStreamState('idle')
  }, [initialSnapshot, stackId])

  useEffect(() => {
    if (!isOnline || !monitorDisabledFromSnapshotRef.current) return
    monitorDisabledFromSnapshotRef.current = false
    setMonitorDisabled(false)
    setMonitorAvailabilityKnown(false)
  }, [isOnline])

  useEffect(() => {
    if (typeof document === 'undefined') return undefined
    const onVisibilityChange = () => setIsPageVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [])

  useEffect(() => {
    const wasVisible = previousPageVisibilityRef.current
    previousPageVisibilityRef.current = isPageVisible
    if (!isPageVisible || wasVisible || readonly || !isOnline || monitorDisabled || !sectionActive) return
    setHistoryTrigger('background')
  }, [isOnline, isPageVisible, monitorDisabled, readonly, sectionActive])

  useEffect(() => {
    const wasActive = previousSectionActiveRef.current
    previousSectionActiveRef.current = sectionActive
    if (!sectionActive || wasActive || readonly || !isOnline || monitorDisabled) return
    setHistoryTrigger('background')
  }, [isOnline, monitorDisabled, readonly, sectionActive])

  const canFetchHistory =
    isOnline && !readonly && Boolean(stack) && !stackMissing && sectionActive && !monitorDisabled

  useEffect(() => {
    if (!canFetchHistory) {
      if (readonly || !isOnline || !stack || stackMissing || !sectionActive || monitorDisabled) {
        setHistoryLoading(false)
      }
      return undefined
    }

    const requestedStackId = stackId
    const requestedWindow = windowKey
    const requestId = ++panelRequestIdRef.current
    let cancelled = false
    setHistoryLoading(true)
    setHistoryError(null)

    void (async () => {
      try {
        const response = await getStackResourceUsageHistory(requestedStackId, requestedWindow)
        if (cancelled || requestId !== panelRequestIdRef.current || stackIdRef.current !== requestedStackId) return
        const windowSeconds = RESOURCE_WINDOW_SECONDS[requestedWindow]
        const normalized = normalizeStackServiceSeries(
          response.services ?? [],
          serviceOrderRef.current,
          windowSeconds,
        )
        const withLive =
          requestedWindow === '7d' || requestedWindow === '30d'
            ? normalized
            : mergeLiveRefIntoSeries(normalized, liveSamplesRef.current, windowSeconds)
        setPanelServices(withLive)
        setHistorySamples(trimStackSamples(response.samples ?? [], windowSeconds))
        setStaleAfterSeconds(response.staleAfterSeconds || 60)
        setMonitorDisabled(false)
        setMonitorAvailabilityKnown(true)
        setHistoryLoaded(true)
        if (requestedWindow === SUMMARY_WINDOW) {
          setSummaryServices(withLive)
          setSummaryLoaded(true)
          setSummaryError(null)
        }
      } catch (error: unknown) {
        if (cancelled || requestId !== panelRequestIdRef.current) return
        if (isMonitorDisabledError(error)) {
          liveSamplesRef.current = {}
          setPanelServices([])
          setHistorySamples([])
          setSummaryServices([])
          setSummaryLoaded(true)
          setHistoryLoaded(false)
          setHistoryError(null)
          setSummaryError(null)
          setStreamError(null)
          monitorDisabledFromSnapshotRef.current = false
          setMonitorDisabled(true)
          setMonitorAvailabilityKnown(true)
          return
        }
        setHistoryError(errorMessage(error))
        setMonitorAvailabilityKnown(true)
      } finally {
        if (!cancelled && requestId === panelRequestIdRef.current) setHistoryLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [canFetchHistory, historyReloadTick, isOnline, monitorDisabled, readonly, sectionActive, serviceOrderKey, stack, stackId, stackMissing, windowKey])

  const canFetchSummary = canFetchHistory && windowKey !== SUMMARY_WINDOW

  useEffect(() => {
    if (!canFetchSummary) return undefined
    const requestedStackId = stackId
    const requestId = ++summaryRequestIdRef.current
    let cancelled = false
    void (async () => {
      try {
        const response = await getStackResourceUsageHistory(requestedStackId, SUMMARY_WINDOW)
        if (cancelled || requestId !== summaryRequestIdRef.current || stackIdRef.current !== requestedStackId) return
        const windowSeconds = RESOURCE_WINDOW_SECONDS[SUMMARY_WINDOW]
        const normalized = normalizeStackServiceSeries(
          response.services ?? [],
          serviceOrderRef.current,
          windowSeconds,
        )
        setSummaryServices(mergeLiveRefIntoSeries(normalized, liveSamplesRef.current, windowSeconds))
        setStaleAfterSeconds(response.staleAfterSeconds || 60)
        setSummaryLoaded(true)
        setSummaryError(null)
      } catch (error: unknown) {
        if (cancelled || requestId !== summaryRequestIdRef.current) return
        if (isMonitorDisabledError(error)) {
          liveSamplesRef.current = {}
          setPanelServices([])
          setHistorySamples([])
          setSummaryServices([])
          setSummaryLoaded(true)
          setHistoryLoaded(false)
          setHistoryError(null)
          setSummaryError(null)
          setStreamError(null)
          monitorDisabledFromSnapshotRef.current = false
          setMonitorDisabled(true)
          return
        }
        setSummaryError(errorMessage(error))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [canFetchSummary, historyReloadTick, isOnline, serviceOrderKey, stack, stackId, windowKey])

  useEffect(() => {
    const order = serviceOrderRef.current
    const allowed = new Set(order.map((service) => service.id))
    liveSamplesRef.current = Object.fromEntries(
      Object.entries(liveSamplesRef.current).filter(([serviceId]) => allowed.has(serviceId)),
    )
    setPanelServices((previous) => (previous.length ? alignSeriesToOrder(previous, order) : previous))
    setSummaryServices((previous) => (previous.length ? alignSeriesToOrder(previous, order) : previous))
  }, [serviceOrderKey])

  const canStream =
    isOnline &&
    isPageVisible &&
    !readonly &&
    sectionActive &&
    Boolean(stack) &&
    !stackMissing &&
    !stackArchived &&
    !monitorDisabled &&
    monitorAvailabilityKnown

  useEffect(() => {
    if (!canStream) {
      setStreamState('idle')
      return undefined
    }

    let closed = false
    let eventSource: EventSource | null = null
    let reconnectTimer: number | null = null
    let reconnectStep = 0

    const clearReconnectTimer = () => {
      if (reconnectTimer != null) {
        window.clearTimeout(reconnectTimer)
        reconnectTimer = null
      }
    }
    const closeSource = () => {
      if (!eventSource) return
      eventSource.close()
      eventSource = null
    }

    const appendLivePayload = (payload: StackResourceLivePayload) => {
      const sampledAt = typeof payload.sampledAt === 'string' ? payload.sampledAt : ''
      if (!sampledAt) return
      const order = serviceOrderRef.current
      const orderIds = new Set(order.map((service) => service.id))
      const payloadServices = (payload.services ?? []).filter(
        (item) => item && typeof item.serviceId === 'string' && orderIds.has(item.serviceId),
      )
      const errorItems = payloadServices.filter(
        (item) => typeof item.error === 'string' && item.error.length > 0,
      )
      const emptyIds = new Set(
        payloadServices
          .filter(
            (item) =>
              !item.sample ||
              typeof item.sample !== 'object' ||
              (typeof item.error === 'string' && item.error.length > 0),
          )
          .map((item) => item.serviceId),
      )
      const entries: StackServiceSampleEntry[] = []
      for (const item of payloadServices) {
        if (emptyIds.has(item.serviceId)) continue
        if (!item.sample || typeof item.sample !== 'object') continue
        entries.push({
          serviceId: item.serviceId,
          serviceName: typeof item.serviceName === 'string' ? item.serviceName : item.serviceId,
          sample: { ...item.sample, sampledAt },
        })
      }
      const nextLive: Record<string, ServiceResourceSample[]> = {}
      for (const [serviceId, samples] of Object.entries(liveSamplesRef.current)) {
        if (orderIds.has(serviceId) && !emptyIds.has(serviceId)) nextLive[serviceId] = samples
      }
      for (const entry of entries) {
        const previous = liveSamplesRef.current[entry.serviceId] ?? []
        const next = mergeIncomingSamplesIntoSeries(
          [{ serviceId: entry.serviceId, serviceName: entry.serviceName, samples: previous }],
          [entry],
          RESOURCE_WINDOW_SECONDS[SUMMARY_WINDOW],
        )[0]?.samples ?? []
        nextLive[entry.serviceId] = next
      }
      liveSamplesRef.current = nextLive

      if (emptyIds.size > 0) {
        setPanelServices((previous) => clearSeriesSamples(previous, emptyIds))
        setSummaryServices((previous) => clearSeriesSamples(previous, emptyIds))
      }
      if (entries.length > 0) {
        const currentWindow = windowKeyRef.current
        if (currentWindow !== '7d' && currentWindow !== '30d') {
          const windowSeconds = RESOURCE_WINDOW_SECONDS[currentWindow]
          setPanelServices((previous) =>
            mergeIncomingSamplesIntoSeries(
              alignSeriesToOrder(previous, order),
              entries,
              windowSeconds,
            ),
          )
        }
        setSummaryServices((previous) =>
          mergeIncomingSamplesIntoSeries(
            alignSeriesToOrder(previous, order),
            entries,
            RESOURCE_WINDOW_SECONDS[SUMMARY_WINDOW],
          ),
        )
        setSummaryLoaded(true)
      }
      const topError = typeof payload.error === 'string' && payload.error ? payload.error : null
      const serviceError = errorItems.length
        ? `${errorItems[0]!.serviceName ?? errorItems[0]!.serviceId}: ${errorItems[0]!.error}`
        : null
      if (topError || serviceError) setStreamError(topError ?? serviceError)
      else if (entries.length > 0 || payloadServices.length > 0) setStreamError(null)
    }

    const onPayloadEvent = (event: Event) => {
      const data = (event as MessageEvent).data
      if (typeof data !== 'string' || !data) return
      try {
        const parsed = JSON.parse(data) as StackResourceLivePayload
        if (!parsed || typeof parsed !== 'object') return
        appendLivePayload(parsed)
      } catch {
        // Ignore malformed payloads and keep the connection alive.
      }
    }

    const onErrorEvent = (event: Event) => {
      const data = (event as MessageEvent).data
      if (typeof data !== 'string' || !data) return
      try {
        const parsed = JSON.parse(data) as { error?: unknown }
        if (parsed.error === 'resource_monitor_disabled') {
          liveSamplesRef.current = {}
          setPanelServices([])
          setHistorySamples([])
          setSummaryServices([])
          setSummaryLoaded(true)
          setHistoryLoaded(false)
          setHistoryError(null)
          setSummaryError(null)
          setStreamError('资源监控已关闭，请在系统设置中启用后重试。')
          monitorDisabledFromSnapshotRef.current = false
          setMonitorDisabled(true)
          closeSource()
          setStreamState('idle')
          return
        }
        if (typeof parsed.error === 'string' && parsed.error) {
          setStreamError(parsed.error)
          if (TERMINAL_STACK_STREAM_ERRORS[parsed.error]) {
            closeSource()
            setStreamState('idle')
            closed = true
          }
        }
      } catch {
        // Ignore malformed payloads and keep the connection alive.
      }
    }

    const scheduleReconnect = () => {
      if (closed || reconnectTimer != null) return
      const delay = SSE_BACKOFF_MS[Math.min(reconnectStep, SSE_BACKOFF_MS.length - 1)]
      reconnectStep += 1
      setStreamState('reconnecting')
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null
        connect()
      }, delay)
    }

    const connect = () => {
      if (closed) return
      setStreamState(reconnectStep === 0 ? 'connecting' : 'reconnecting')
      const source = newStackResourceUsageEventsSource(stackId)
      eventSource = source
      source.onopen = () => {
        if (closed) return
        reconnectStep = 0
        setStreamState('live')
        setStreamError(null)
      }
      source.onerror = () => {
        if (closed) return
        closeSource()
        scheduleReconnect()
      }
      source.addEventListener('resource_usage_snapshot', onPayloadEvent)
      source.addEventListener('resource_usage_tick', onPayloadEvent)
      source.addEventListener('resource_usage_error', onErrorEvent)
    }

    connect()
    return () => {
      closed = true
      clearReconnectTimer()
      closeSource()
      setStreamState('idle')
    }
  }, [canStream, isOnline, isPageVisible, monitorAvailabilityKnown, monitorDisabled, readonly, sectionActive, serviceOrderKey, stackArchived, stackId, stackMissing, streamRefreshTick])

  const onWindowChange = useCallback((nextWindowKey: ServiceResourceUsageWindow) => {
    setHistoryTrigger('user-action')
    setHistoryLoaded(false)
    setHistorySamples([])
    setPanelServices([])
    setWindowKey(nextWindowKey)
  }, [])

  const onRetry = useCallback(() => {
    setHistoryTrigger('user-action')
    setMonitorDisabled(false)
    setMonitorAvailabilityKnown(false)
    setSummaryLoaded(false)
    setHistoryLoaded(false)
    setHistoryError(null)
    setSummaryError(null)
    setStreamError(null)
    setHistorySamples([])
    setHistoryReloadTick((current) => current + 1)
    setStreamRefreshTick((current) => current + 1)
  }, [])

  const panelSamples = useMemo(() => aggregateStackSamples(panelServices), [panelServices])
  const summarySamples = useMemo(() => aggregateStackSamples(summaryServices), [summaryServices])
  const latestByService = useMemo(() => latestSampleByService(summaryServices), [summaryServices])
  const summaryAggregate = summarySamples.length ? summarySamples[summarySamples.length - 1] : null
  const dataServiceCount = summaryServices.filter((service) => service.samples.length > 0).length
  const noDataServiceCount = Math.max(serviceOrder.length - dataServiceCount, 0)
  const latestSummaryTime = summaryAggregate ? Date.parse(summaryAggregate.sampledAt) : Number.NaN

  useEffect(() => {
    if (!Number.isFinite(latestSummaryTime)) {
      setStale(false)
      return undefined
    }
    const staleAt = latestSummaryTime + Math.max(0, staleAfterSeconds) * 1000
    const update = () => setStale(Date.now() > staleAt)
    update()
    const delay = staleAt - Date.now()
    if (delay <= 0) return undefined
    const timer = window.setTimeout(update, Math.min(delay + 50, 2_147_483_647))
    return () => window.clearTimeout(timer)
  }, [latestSummaryTime, staleAfterSeconds])

  const summary = useMemo<StackResourceMonitorSummary>(
    () => ({
      latestByService,
      aggregate: summaryAggregate,
      dataServiceCount,
      noDataServiceCount,
      stale,
      summaryError,
    }),
    [dataServiceCount, latestByService, noDataServiceCount, stale, summaryAggregate, summaryError],
  )

  const monitoringSnapshot = useMemo<StackMonitoringSnapshot | null>(() => {
    if (!summaryLoaded && !monitorDisabled) return null
    return {
      fetchedAt: summaryAggregate?.sampledAt ?? null,
      windowKey: SUMMARY_WINDOW,
      samples: summarySamples,
      services: summaryServices,
      monitorDisabled,
      staleAfterSeconds,
    }
  }, [monitorDisabled, staleAfterSeconds, summaryAggregate?.sampledAt, summaryLoaded, summarySamples, summaryServices])

  const panel = useMemo<StackResourceMonitorPanelState>(
    () => ({
      windowKey,
      services: panelServices,
      samples: panelSamples,
      historySamples,
      historyLoading,
      historyLoaded,
      historyTrigger,
      historyError,
      monitorDisabled,
      streamState,
      streamError,
      isPageVisible,
      readonly,
      isOnline,
      staleAfterSeconds,
      onWindowChange,
      onRetry,
    }),
    [
      historyError,
      historyLoaded,
      historyLoading,
      historySamples,
      historyTrigger,
      isOnline,
      isPageVisible,
      monitorDisabled,
      onRetry,
      onWindowChange,
      panelSamples,
      panelServices,
      readonly,
      staleAfterSeconds,
      streamError,
      streamState,
      windowKey,
    ],
  )

  return { panel, summary, monitoringSnapshot }
}
