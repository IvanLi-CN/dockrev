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
  aggregateLatestStackSamples,
  aggregateStackSamples,
  latestSampleByService,
  mergeIncomingSamplesIntoSeries,
  normalizeStackServiceSeries,
  trimStackSamples,
  type StackServiceOutage,
  type StackServiceSampleEntry,
} from './stackResourceMonitorHelpers'

export type StackResourceStreamState = 'idle' | 'connecting' | 'live' | 'reconnecting'

export type StackResourceMonitorPanelState = {
  windowKey: ServiceResourceUsageWindow
  services: StackMonitoringServiceSeries[]
  samples: ServiceResourceSample[]
  historySamples: ServiceResourceSample[]
  liveOutages: StackServiceOutage[]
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
  unavailableServiceIds: ReadonlySet<string>
  staleServiceIds: ReadonlySet<string>
  staleServiceCount: number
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
const MONITORING_SNAPSHOT_THROTTLE_MS = 15_000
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
  return mergeIncomingSamplesIntoSeries(series, incoming, windowSeconds)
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

function findLastOutageIndex(outages: StackServiceOutage[], serviceId: string): number {
  for (let index = outages.length - 1; index >= 0; index -= 1) {
    if (outages[index]!.serviceId === serviceId) return index
  }
  return -1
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
  const [liveOutages, setLiveOutages] = useState<StackServiceOutage[]>([])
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
  const [monitorAvailabilityKnown, setMonitorAvailabilityKnown] = useState(false)
  const [staleAfterSeconds, setStaleAfterSeconds] = useState(initialSnapshot?.staleAfterSeconds ?? 60)
  const [streamState, setStreamState] = useState<StackResourceStreamState>('idle')
  const [streamError, setStreamError] = useState<string | null>(null)
  const [stale, setStale] = useState(false)
  const [unavailableServiceIds, setUnavailableServiceIds] = useState<Set<string>>(() => new Set())
  const [staleServiceIds, setStaleServiceIds] = useState<Set<string>>(() => new Set())
  const [monitoringSnapshot, setMonitoringSnapshot] = useState<StackMonitoringSnapshot | null>(null)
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
  const liveOutagesRef = useRef<StackServiceOutage[]>([])
  const outageStartsRef = useRef<Record<string, number>>({})
  const serviceErrorsRef = useRef<Record<string, { serviceName: string; error: string }>>({})
  const clearLiveOutages = useCallback(() => {
    outageStartsRef.current = {}
    liveOutagesRef.current = []
    setLiveOutages([])
  }, [])
  const clearServiceErrors = useCallback(() => {
    serviceErrorsRef.current = {}
  }, [])
  const windowKeyRef = useRef(windowKey)
  windowKeyRef.current = windowKey
  const panelRequestIdRef = useRef(0)
  const summaryRequestIdRef = useRef(0)
  const stackIdRef = useRef(stackId)
  stackIdRef.current = stackId
  const previousPageVisibilityRef = useRef(isPageVisible)
  const previousSectionActiveRef = useRef(sectionActive)
  const snapshotCandidateRef = useRef<StackMonitoringSnapshot | null>(null)
  const snapshotTimerRef = useRef<number | null>(null)
  const lastSnapshotCommitRef = useRef(0)

  useEffect(() => {
    liveSamplesRef.current = {}
    clearLiveOutages()
    monitorDisabledFromSnapshotRef.current = false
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
    setUnavailableServiceIds(new Set())
    setStaleServiceIds(new Set())
    setMonitoringSnapshot(null)
    lastSnapshotCommitRef.current = 0
    if (snapshotTimerRef.current != null) {
      window.clearTimeout(snapshotTimerRef.current)
      snapshotTimerRef.current = null
    }
    setStreamError(null)
    clearServiceErrors()
    setStreamState('idle')
  }, [clearLiveOutages, clearServiceErrors, stackId])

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
    clearLiveOutages()
    clearServiceErrors()
    setUnavailableServiceIds(new Set())
    setStaleServiceIds(new Set())
    setSummaryLoaded(true)
    setHistoryLoaded(nextServices.length > 0 || initialSnapshot.monitorDisabled === true)
    setHistoryLoading(false)
    const snapshotDisabled = initialSnapshot.monitorDisabled === true
    monitorDisabledFromSnapshotRef.current = snapshotDisabled
    setMonitorDisabled(isOnlineRef.current ? false : snapshotDisabled)
    setMonitorAvailabilityKnown(false)
    setStaleAfterSeconds(initialSnapshot.staleAfterSeconds ?? 60)
    setHistoryError(null)
    setSummaryError(null)
    setStreamError(null)
    setStreamState('idle')
  }, [clearLiveOutages, clearServiceErrors, initialSnapshot, stackId])

  useEffect(() => {
    if (!isOnline) return
    if (monitorDisabledFromSnapshotRef.current) {
      monitorDisabledFromSnapshotRef.current = false
      setMonitorDisabled(false)
    }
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
    setHistoryReloadTick((current) => current + 1)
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
          clearLiveOutages()
          clearServiceErrors()
          setPanelServices([])
          setHistorySamples([])
          setSummaryServices([])
          setSummaryLoaded(true)
          setHistoryLoaded(false)
          setHistoryError(null)
          setSummaryError(null)
          setStreamError(null)
          setUnavailableServiceIds(new Set())
          setStaleServiceIds(new Set())
          setMonitoringSnapshot(null)
          lastSnapshotCommitRef.current = 0
          if (snapshotTimerRef.current != null) {
            window.clearTimeout(snapshotTimerRef.current)
            snapshotTimerRef.current = null
          }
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
  }, [canFetchHistory, clearLiveOutages, clearServiceErrors, historyReloadTick, isOnline, monitorDisabled, readonly, sectionActive, serviceOrderKey, stack, stackId, stackMissing, windowKey])

  const canFetchSummary =
    isOnline &&
    !readonly &&
    Boolean(stack) &&
    !stackMissing &&
    !monitorDisabled &&
    (!sectionActive || windowKey !== SUMMARY_WINDOW)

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
          clearLiveOutages()
          clearServiceErrors()
          setPanelServices([])
          setHistorySamples([])
          setSummaryServices([])
          setSummaryLoaded(true)
          setHistoryLoaded(false)
          setHistoryError(null)
          setSummaryError(null)
          setStreamError(null)
          setUnavailableServiceIds(new Set())
          setStaleServiceIds(new Set())
          setMonitoringSnapshot(null)
          lastSnapshotCommitRef.current = 0
          if (snapshotTimerRef.current != null) {
            window.clearTimeout(snapshotTimerRef.current)
            snapshotTimerRef.current = null
          }
          monitorDisabledFromSnapshotRef.current = false
          setMonitorDisabled(true)
          setMonitorAvailabilityKnown(true)
          return
        }
        setSummaryError(errorMessage(error))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [canFetchSummary, clearLiveOutages, clearServiceErrors, historyReloadTick, isOnline, serviceOrderKey, stack, stackId, windowKey])

  useEffect(() => {
    const order = serviceOrderRef.current
    const allowed = new Set(order.map((service) => service.id))
    liveSamplesRef.current = Object.fromEntries(
      Object.entries(liveSamplesRef.current).filter(([serviceId]) => allowed.has(serviceId)),
    )
    setPanelServices((previous) => (previous.length ? alignSeriesToOrder(previous, order) : previous))
    setSummaryServices((previous) => (previous.length ? alignSeriesToOrder(previous, order) : previous))
    setUnavailableServiceIds((previous) => {
      if (!previous.size) return previous
      const next = new Set(Array.from(previous).filter((serviceId) => allowed.has(serviceId)))
      return next.size === previous.size ? previous : next
    })
    setStaleServiceIds((previous) => {
      if (!previous.size) return previous
      const next = new Set(Array.from(previous).filter((serviceId) => allowed.has(serviceId)))
      return next.size === previous.size ? previous : next
    })
    for (const serviceId of Object.keys(outageStartsRef.current)) {
      if (!allowed.has(serviceId)) delete outageStartsRef.current[serviceId]
    }
    const nextOutages = liveOutagesRef.current.filter((outage) => allowed.has(outage.serviceId))
    if (nextOutages.length !== liveOutagesRef.current.length) {
      liveOutagesRef.current = nextOutages
      setLiveOutages(nextOutages)
    }
  }, [serviceOrderKey])

  useEffect(() => {
    if (!stackMissing && !stackArchived && !monitorDisabled) return
    clearLiveOutages()
    setUnavailableServiceIds((previous) => (previous.size ? new Set() : previous))
    setStaleServiceIds((previous) => (previous.size ? new Set() : previous))
  }, [clearLiveOutages, monitorDisabled, stackArchived, stackMissing])

  const canStream =
    isOnline &&
    isPageVisible &&
    !readonly &&
    sectionActive &&
    Boolean(stack) &&
    !stackMissing &&
    !stackArchived &&
    serviceOrder.length > 0 &&
    !monitorDisabled &&
    monitorAvailabilityKnown

  useEffect(() => {
    if (!canStream) {
      setStreamState('idle')
      setStreamError(null)
      clearServiceErrors()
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
      const tickMs = Date.parse(sampledAt)
      const outageAt = Number.isFinite(tickMs) ? tickMs : Date.now()
      const availableIds = new Set(entries.map((entry) => entry.serviceId))
      let nextOutages = liveOutagesRef.current
      let outagesChanged = false
      for (const serviceId of Object.keys(outageStartsRef.current)) {
        const index = findLastOutageIndex(nextOutages, serviceId)
        if (index >= 0 && nextOutages[index]!.end !== outageAt) {
          nextOutages = nextOutages.slice()
          nextOutages[index] = { ...nextOutages[index]!, end: outageAt }
          outagesChanged = true
        }
      }
      for (const item of payloadServices) {
        const serviceName =
          typeof item.serviceName === 'string' && item.serviceName ? item.serviceName : item.serviceId
        if (emptyIds.has(item.serviceId)) {
          if (outageStartsRef.current[item.serviceId] == null) {
            outageStartsRef.current[item.serviceId] = outageAt
            nextOutages = [
              ...nextOutages,
              { serviceId: item.serviceId, start: outageAt, end: outageAt },
            ]
            outagesChanged = true
          }
          if (typeof item.error === 'string' && item.error.length > 0) {
            serviceErrorsRef.current[item.serviceId] = { serviceName, error: item.error }
          } else {
            delete serviceErrorsRef.current[item.serviceId]
          }
        } else if (availableIds.has(item.serviceId)) {
          delete serviceErrorsRef.current[item.serviceId]
          if (outageStartsRef.current[item.serviceId] != null) {
            delete outageStartsRef.current[item.serviceId]
          }
        }
      }
      if (outagesChanged) {
        liveOutagesRef.current = nextOutages
        setLiveOutages(nextOutages)
      }
      const liveBufferSeconds =
        windowKeyRef.current === '7d' || windowKeyRef.current === '30d'
          ? RESOURCE_WINDOW_SECONDS[SUMMARY_WINDOW]
          : Math.min(
              RESOURCE_WINDOW_SECONDS[windowKeyRef.current],
              RESOURCE_WINDOW_SECONDS[SUMMARY_WINDOW],
            )
      const nextLive: Record<string, ServiceResourceSample[]> = {}
      for (const [serviceId, samples] of Object.entries(liveSamplesRef.current)) {
        if (orderIds.has(serviceId)) nextLive[serviceId] = samples
      }
      for (const entry of entries) {
        const previous = liveSamplesRef.current[entry.serviceId] ?? []
        const next = mergeIncomingSamplesIntoSeries(
          [{ serviceId: entry.serviceId, serviceName: entry.serviceName, samples: previous }],
          [entry],
          liveBufferSeconds,
        )[0]?.samples ?? []
        nextLive[entry.serviceId] = next
      }
      liveSamplesRef.current = nextLive

      if (payloadServices.length > 0) {
        setUnavailableServiceIds((previous) => {
          let next: Set<string> | null = null
          for (const item of payloadServices) {
            if (emptyIds.has(item.serviceId)) {
              if (!previous.has(item.serviceId) && !next?.has(item.serviceId)) {
                next = next ?? new Set(previous)
                next.add(item.serviceId)
              }
            } else if (availableIds.has(item.serviceId) && previous.has(item.serviceId)) {
              next = next ?? new Set(previous)
              next.delete(item.serviceId)
            }
          }
          return next ?? previous
        })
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
      }
      const topError = typeof payload.error === 'string' && payload.error ? payload.error : null
      if (topError) {
        setStreamError(topError)
      } else {
        const remainingError = Object.values(serviceErrorsRef.current)[0]
        if (remainingError) setStreamError(`${remainingError.serviceName}: ${remainingError.error}`)
        else setStreamError(null)
      }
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
          clearLiveOutages()
          clearServiceErrors()
          setPanelServices([])
          setHistorySamples([])
          setSummaryServices([])
          setSummaryLoaded(true)
          setHistoryLoaded(false)
          setHistoryError(null)
          setSummaryError(null)
          setStreamError('资源监控已关闭，请在系统设置中启用后重试。')
          setUnavailableServiceIds(new Set())
          setStaleServiceIds(new Set())
          setMonitoringSnapshot(null)
          lastSnapshotCommitRef.current = 0
          if (snapshotTimerRef.current != null) {
            window.clearTimeout(snapshotTimerRef.current)
            snapshotTimerRef.current = null
          }
          monitorDisabledFromSnapshotRef.current = false
          setMonitorDisabled(true)
          setMonitorAvailabilityKnown(true)
          closeSource()
          setStreamState('idle')
          return
        }
        if (parsed.error === 'stack_has_no_services') {
          closeSource()
          setStreamState('idle')
          setStreamError(null)
          clearServiceErrors()
          closed = true
          return
        }
        if (typeof parsed.error === 'string' && parsed.error) {
          if (TERMINAL_STACK_STREAM_ERRORS[parsed.error]) {
            setStreamError(parsed.error)
            closeSource()
            setStreamState('idle')
            closed = true
          } else {
            const activeIds = serviceOrderRef.current.map((service) => service.id)
            if (activeIds.length > 0) {
              const outageAt = Date.now()
              let nextOutages = liveOutagesRef.current
              let outagesChanged = false
              for (const serviceId of activeIds) {
                if (outageStartsRef.current[serviceId] == null) {
                  outageStartsRef.current[serviceId] = outageAt
                  nextOutages = [
                    ...nextOutages,
                    { serviceId, start: outageAt, end: outageAt },
                  ]
                  outagesChanged = true
                } else {
                  const index = findLastOutageIndex(nextOutages, serviceId)
                  if (index >= 0 && nextOutages[index]!.end !== outageAt) {
                    nextOutages = nextOutages.slice()
                    nextOutages[index] = { ...nextOutages[index]!, end: outageAt }
                    outagesChanged = true
                  }
                }
              }
              if (outagesChanged) {
                liveOutagesRef.current = nextOutages
                setLiveOutages(nextOutages)
              }
              for (const serviceId of activeIds) {
                const service = serviceOrderRef.current.find((item) => item.id === serviceId)
                serviceErrorsRef.current[serviceId] = {
                  serviceName: service?.name ?? serviceId,
                  error: parsed.error,
                }
              }
              setStreamError(parsed.error)
              setUnavailableServiceIds((previous) => {
                let next: Set<string> | null = null
                for (const serviceId of activeIds) {
                  if (!previous.has(serviceId)) {
                    next = next ?? new Set(previous)
                    next.add(serviceId)
                  }
                }
                return next ?? previous
              })
            }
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
        clearServiceErrors()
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
  }, [canStream, clearLiveOutages, clearServiceErrors, isOnline, isPageVisible, monitorAvailabilityKnown, monitorDisabled, readonly, sectionActive, serviceOrderKey, stackArchived, stackId, stackMissing, streamRefreshTick])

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
    clearLiveOutages()
    clearServiceErrors()
    setUnavailableServiceIds(new Set())
    setStaleServiceIds(new Set())
    setMonitoringSnapshot(null)
    lastSnapshotCommitRef.current = 0
    if (snapshotTimerRef.current != null) {
      window.clearTimeout(snapshotTimerRef.current)
      snapshotTimerRef.current = null
    }
    setHistoryReloadTick((current) => current + 1)
    setStreamRefreshTick((current) => current + 1)
  }, [clearLiveOutages, clearServiceErrors])

  const panelSamples = useMemo(() => aggregateStackSamples(panelServices), [panelServices])
  const summarySamples = useMemo(() => aggregateStackSamples(summaryServices), [summaryServices])
  useEffect(() => {
    if (stackArchived) {
      setStaleServiceIds((previous) => (previous.size ? new Set() : previous))
      return undefined
    }
    const thresholdMs = Math.max(0, staleAfterSeconds) * 1000
    const compute = () => {
      const now = Date.now()
      const next = new Set<string>()
      for (const service of summaryServices) {
        if (unavailableServiceIds.has(service.serviceId)) continue
        const latest = service.samples[service.samples.length - 1]
        if (!latest) continue
        const ts = Date.parse(latest.sampledAt)
        if (!Number.isFinite(ts) || now - ts > thresholdMs) next.add(service.serviceId)
      }
      setStaleServiceIds((previous) => {
        if (previous.size === next.size && Array.from(next).every((id) => previous.has(id))) {
          return previous
        }
        return next
      })
    }
    compute()
    const timer = window.setInterval(compute, 1000)
    return () => window.clearInterval(timer)
  }, [stackArchived, staleAfterSeconds, summaryServices, unavailableServiceIds])

  const latestByService = useMemo(() => {
    const hidden = new Set<string>(unavailableServiceIds)
    for (const serviceId of staleServiceIds) hidden.add(serviceId)
    return latestSampleByService(summaryServices, hidden)
  }, [staleServiceIds, summaryServices, unavailableServiceIds])
  const latestSummaryTime = useMemo(() => {
    let latest = Number.NaN
    for (const service of summaryServices) {
      if (unavailableServiceIds.has(service.serviceId)) continue
      const sample = service.samples[service.samples.length - 1]
      if (!sample) continue
      const ts = Date.parse(sample.sampledAt)
      if (Number.isFinite(ts) && (!Number.isFinite(latest) || ts > latest)) latest = ts
    }
    return latest
  }, [summaryServices, unavailableServiceIds])
  const summaryAggregate = useMemo(() => {
    if (!summaryServices.length) return null
    const excluded = new Set<string>(unavailableServiceIds)
    for (const serviceId of staleServiceIds) excluded.add(serviceId)
    return aggregateLatestStackSamples(summaryServices, excluded)
  }, [staleServiceIds, summaryServices, unavailableServiceIds])
  const { dataServiceCount, noDataServiceCount, staleServiceCount } = useMemo(() => {
    const seriesById = new Map(summaryServices.map((service) => [service.serviceId, service]))
    let data = 0
    let noData = 0
    let staleCount = 0
    for (const service of serviceOrder) {
      const hasSamples = Boolean(seriesById.get(service.id)?.samples.length)
      if (unavailableServiceIds.has(service.id) || !hasSamples) noData += 1
      else if (staleServiceIds.has(service.id)) staleCount += 1
      else data += 1
    }
    return { dataServiceCount: data, noDataServiceCount: noData, staleServiceCount: staleCount }
  }, [serviceOrder, staleServiceIds, summaryServices, unavailableServiceIds])
  useEffect(() => {
    if (stackArchived) {
      setStale(false)
      return undefined
    }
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
  }, [latestSummaryTime, stackArchived, staleAfterSeconds])

  const summary = useMemo<StackResourceMonitorSummary>(
    () => ({
      latestByService,
      aggregate: summaryAggregate,
      dataServiceCount,
      noDataServiceCount,
      unavailableServiceIds,
      staleServiceIds,
      staleServiceCount,
      stale,
      summaryError,
    }),
    [
      dataServiceCount,
      latestByService,
      noDataServiceCount,
      stale,
      staleServiceCount,
      staleServiceIds,
      summaryAggregate,
      summaryError,
      unavailableServiceIds,
    ],
  )

  const snapshotCandidate = useMemo<StackMonitoringSnapshot | null>(() => {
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
  snapshotCandidateRef.current = snapshotCandidate

  const commitMonitoringSnapshot = useCallback(() => {
    if (snapshotTimerRef.current != null) {
      window.clearTimeout(snapshotTimerRef.current)
      snapshotTimerRef.current = null
    }
    const candidate = snapshotCandidateRef.current
    if (!candidate) return
    lastSnapshotCommitRef.current = Date.now()
    setMonitoringSnapshot(candidate)
  }, [])

  useEffect(() => {
    if (!snapshotCandidate) return
    if (monitoringSnapshot === snapshotCandidate) return
    const last = monitoringSnapshot
    const immediate =
      lastSnapshotCommitRef.current === 0 ||
      last === null ||
      last.monitorDisabled !== snapshotCandidate.monitorDisabled ||
      last.staleAfterSeconds !== snapshotCandidate.staleAfterSeconds
    if (immediate) {
      commitMonitoringSnapshot()
      return
    }
    if (snapshotTimerRef.current != null) return
    const elapsed = Date.now() - lastSnapshotCommitRef.current
    const delay = Math.max(0, MONITORING_SNAPSHOT_THROTTLE_MS - elapsed)
    snapshotTimerRef.current = window.setTimeout(commitMonitoringSnapshot, delay)
  }, [commitMonitoringSnapshot, monitoringSnapshot, snapshotCandidate])

  useEffect(() => () => {
    if (snapshotTimerRef.current != null) {
      window.clearTimeout(snapshotTimerRef.current)
      snapshotTimerRef.current = null
    }
  }, [])

  const panel = useMemo<StackResourceMonitorPanelState>(
    () => ({
      windowKey,
      services: panelServices,
      samples: panelSamples,
      historySamples,
      liveOutages,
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
      liveOutages,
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
