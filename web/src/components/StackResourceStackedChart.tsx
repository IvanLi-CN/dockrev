import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import type {
  ServiceResourceSample,
  ServiceResourceUsageWindow,
  StackMonitoringServiceSeries,
} from '../api'
import {
  computeSampleCadence,
  deriveResourceGapIntervals,
  isContinuousResourceGap,
  type ResourceGapInterval,
} from './resourceGapIntervals'
import type { StackServiceOutage } from '../pages/stackResourceMonitorHelpers'

export type StackChartMetric = 'cpu' | 'memory' | 'network' | 'disk' | 'pids'

type Side = 'positive' | 'negative'

type ChartNode = {
  x: number
  isBreak: boolean
}

type LayerPoint = {
  x: number
  upper: number | null
  lower: number | null
}

type HoverState =
  | { kind: 'sample'; timestamp: number }
  | { kind: 'gap'; timestamp: number; gap: ResourceGapInterval }

type ValuePair = {
  positive: number | null
  negative: number | null
}

type SeriesLookup = {
  timestamps: number[]
  samples: ServiceResourceSample[]
}

type NodeValues = {
  x: number
  isBreak: boolean
  positiveValues: Array<number | null>
  negativeValues: Array<number | null>
  completePositive: boolean
  completeNegative: boolean
  totalPositive: number | null
  totalNegative: number | null
}

type StepPoint = { x: number; y: number }

type StepCommand =
  | { kind: 'H'; x: number; from: StepPoint; to: StepPoint }
  | { kind: 'V'; y: number; from: StepPoint; to: StepPoint }
  | { kind: 'Q'; cx: number; cy: number; x: number; y: number; from: StepPoint; to: StepPoint }

const STACK_CHART_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  '#a78bfa',
  '#f472b6',
  '#2dd4bf',
]

const DEFAULT_CHART_WIDTH = 900
const DEFAULT_CHART_HEIGHT = 300
const MAX_AGGREGATED_CHART_POINTS = 480
const CHART_INSETS = {
  left: 58,
  right: 16,
  top: 18,
  bottom: 36,
}

function buildChartBox(width: number, height: number) {
  return {
    ...CHART_INSETS,
    width: Math.max(120, width - CHART_INSETS.left - CHART_INSETS.right),
    height: Math.max(80, height - CHART_INSETS.top - CHART_INSETS.bottom),
  }
}

function formatNumber(value: number): string {
  return value.toFixed(2)
}

function parseSampleTs(sample: ServiceResourceSample): number | null {
  const ts = Date.parse(sample.sampledAt)
  return Number.isFinite(ts) ? ts : null
}

function isBidirectionalMetric(metric: StackChartMetric): boolean {
  return metric === 'network' || metric === 'disk'
}

function metricValuePair(sample: ServiceResourceSample, metric: StackChartMetric): ValuePair {
  if (metric === 'cpu') return { positive: sample.cpuPercent, negative: null }
  if (metric === 'memory') return { positive: sample.memUsedBytes ?? null, negative: null }
  if (metric === 'pids') return { positive: sample.pids ?? null, negative: null }
  if (metric === 'network') {
    return {
      positive: sample.netRxRateBps ?? null,
      negative: sample.netTxRateBps == null ? null : -Math.abs(sample.netTxRateBps),
    }
  }
  return {
    positive: sample.blockReadRateBps ?? null,
    negative: sample.blockWriteRateBps == null ? null : -Math.abs(sample.blockWriteRateBps),
  }
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString([], {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function downsampleStackChartServices(
  services: StackMonitoringServiceSeries[],
  boundaryTimestamps?: Iterable<number>,
): StackMonitoringServiceSeries[] {
  const totalSamples = services.reduce((total, service) => total + service.samples.length, 0)
  if (totalSamples <= MAX_AGGREGATED_CHART_POINTS) return services

  const parsedServices = services.map((service) => {
    let first: number | null = null
    let last: number | null = null
    const parsed = service.samples.map((sample) => {
      const ts = parseSampleTs(sample)
      if (ts != null) {
        if (first == null) first = ts
        last = ts
      }
      return { sample, ts }
    })
    return { service, parsed, first, last }
  })
  const timestamps = new Set<number>()
  for (const { parsed } of parsedServices) {
    for (const { ts } of parsed) if (ts != null) timestamps.add(ts)
  }
  const sorted = Array.from(timestamps).sort((left, right) => left - right)
  if (sorted.length <= MAX_AGGREGATED_CHART_POINTS) return services
  const stride = Math.ceil((sorted.length - 1) / (MAX_AGGREGATED_CHART_POINTS - 1))
  const retained = new Set<number>()
  for (let index = 0; index < sorted.length; index += stride) retained.add(sorted[index]!)
  retained.add(sorted[sorted.length - 1]!)
  if (boundaryTimestamps) {
    for (const timestamp of boundaryTimestamps) retained.add(timestamp)
  }
  for (const { first, last } of parsedServices) {
    if (first != null) retained.add(first)
    if (last != null) retained.add(last)
  }
  return parsedServices.map(({ service, parsed }) => ({
    ...service,
    samples: parsed
      .filter(({ ts }) => ts != null && retained.has(ts))
      .map(({ sample }) => sample),
  }))
}

function buildNodes(
  services: StackMonitoringServiceSeries[],
  gaps: ResourceGapInterval[],
  range?: { minX: number; maxX: number },
): ChartNode[] {
  const timestamps = new Set<number>()
  for (const service of services) {
    for (const sample of service.samples) {
      const ts = parseSampleTs(sample)
      if (ts != null && (!range || (ts >= range.minX && ts <= range.maxX))) timestamps.add(ts)
    }
  }
  const sorted = Array.from(timestamps).sort((left, right) => left - right)
  const nodes: ChartNode[] = sorted.map((x) => ({ x, isBreak: false }))
  const minX = range?.minX ?? sorted[0]
  const maxX = range?.maxX ?? sorted[sorted.length - 1]
  if (minX != null && maxX != null) {
    for (const gap of gaps) {
      const start = Math.max(gap.start, minX)
      const end = Math.min(gap.end, maxX)
      if (end <= start) continue
      nodes.push({ x: start + (end - start) / 2, isBreak: true })
    }
  }
  return nodes.sort((left, right) => left.x - right.x || Number(left.isBreak) - Number(right.isBreak))
}

function sampleAtOrBefore(
  lookup: SeriesLookup | undefined,
  timestamp: number,
): ServiceResourceSample | null {
  if (!lookup || !lookup.timestamps.length) return null
  let low = 0
  let high = lookup.timestamps.length - 1
  let best = -1
  while (low <= high) {
    const middle = (low + high) >>> 1
    if (lookup.timestamps[middle]! <= timestamp) {
      best = middle
      low = middle + 1
    } else {
      high = middle - 1
    }
  }
  return best >= 0 ? lookup.samples[best]! : null
}

function isTimestampInGap(timestamp: number, gaps: ResourceGapInterval[]): boolean {
  for (const gap of gaps) {
    if (timestamp > gap.start && timestamp < gap.end) return true
  }
  return false
}

function sampleForNode(
  serviceId: string,
  node: ChartNode,
  seriesByService: Map<string, SeriesLookup>,
  gaps: ResourceGapInterval[],
): ServiceResourceSample | null {
  if (node.isBreak || isTimestampInGap(node.x, gaps)) return null
  return sampleAtOrBefore(seriesByService.get(serviceId), node.x)
}

function mergeResourceGaps(gaps: ResourceGapInterval[]): ResourceGapInterval[] {
  if (!gaps.length) return gaps
  const sorted = [...gaps].sort((left, right) => left.start - right.start || left.end - right.end)
  const merged: ResourceGapInterval[] = []
  for (const gap of sorted) {
    const previous = merged[merged.length - 1]
    if (previous && gap.start <= previous.end) {
      merged[merged.length - 1] = {
        start: previous.start,
        end: Math.max(previous.end, gap.end),
        kind: previous.kind === gap.kind ? previous.kind : 'unavailable',
        missingSamples: Math.max(previous.missingSamples, gap.missingSamples),
      }
      continue
    }
    merged.push({ ...gap })
  }
  return merged
}

function findNearestNodeIndex(nodes: ChartNode[], timestamp: number): number {
  if (!nodes.length) return -1
  let low = 0
  let high = nodes.length - 1
  while (low < high) {
    const middle = (low + high) >>> 1
    if (nodes[middle]!.x < timestamp) low = middle + 1
    else high = middle
  }
  const right = low
  const left = right > 0 ? right - 1 : right
  const rightDistance = Math.abs(nodes[right]!.x - timestamp)
  const leftDistance = Math.abs(nodes[left]!.x - timestamp)
  return leftDistance <= rightDistance ? left : right
}

function buildLayerPoints(
  nodeValues: NodeValues[],
  visibleServices: StackMonitoringServiceSeries[],
  side: Side,
): Map<string, LayerPoint[]> {
  const result = new Map<string, LayerPoint[]>()
  for (const service of visibleServices) result.set(service.serviceId, [])
  for (const node of nodeValues) {
    const values = side === 'positive' ? node.positiveValues : node.negativeValues
    const complete = side === 'positive' ? node.completePositive : node.completeNegative
    let prefix = 0
    for (let index = 0; index < visibleServices.length; index += 1) {
      const service = visibleServices[index]!
      const value = values[index]
      if (!complete || value == null) {
        result.get(service.serviceId)!.push({ x: node.x, upper: null, lower: null })
        continue
      }
      const lower = prefix
      const upper = prefix + value
      prefix = upper
      result.get(service.serviceId)!.push({ x: node.x, upper, lower })
    }
  }
  return result
}

function splitLayerSegments(points: LayerPoint[]): LayerPoint[][] {
  const segments: LayerPoint[][] = []
  let current: LayerPoint[] = []
  for (const point of points) {
    if (point.upper == null || point.lower == null) {
      if (current.length) segments.push(current)
      current = []
      continue
    }
    current.push(point)
  }
  if (current.length) segments.push(current)
  return segments
}

function traceStepCommands(points: StepPoint[], rounded: boolean): StepCommand[] {
  const [first] = points
  if (!first) return []
  const commands: StepCommand[] = []
  let current: StepPoint = first
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1]!
    const point = points[index]!
    const verticalDelta = point.y - previous.y
    const cornerRadius = rounded
      ? Math.min(3, Math.abs(point.x - previous.x) / 4, Math.abs(verticalDelta) / 2)
      : 0
    if (cornerRadius > 0) {
      const verticalDirection = verticalDelta > 0 ? 1 : -1
      const exitRadius = index < points.length - 1 ? cornerRadius : 0
      const horizontalEnd = { x: point.x - cornerRadius, y: current.y }
      commands.push({ kind: 'H', x: horizontalEnd.x, from: current, to: horizontalEnd })
      const entryEnd = { x: point.x, y: previous.y + verticalDirection * cornerRadius }
      commands.push({
        kind: 'Q',
        cx: point.x,
        cy: previous.y,
        x: entryEnd.x,
        y: entryEnd.y,
        from: horizontalEnd,
        to: entryEnd,
      })
      const verticalEnd = { x: point.x, y: point.y - verticalDirection * exitRadius }
      commands.push({ kind: 'V', y: verticalEnd.y, from: entryEnd, to: verticalEnd })
      current = verticalEnd
      if (exitRadius > 0) {
        const exitEnd = { x: point.x + exitRadius, y: point.y }
        commands.push({
          kind: 'Q',
          cx: point.x,
          cy: point.y,
          x: exitEnd.x,
          y: exitEnd.y,
          from: verticalEnd,
          to: exitEnd,
        })
        current = exitEnd
      }
      continue
    }
    const horizontalEnd = { x: point.x, y: current.y }
    commands.push({ kind: 'H', x: horizontalEnd.x, from: current, to: horizontalEnd })
    const verticalEnd = { x: point.x, y: point.y }
    commands.push({ kind: 'V', y: verticalEnd.y, from: horizontalEnd, to: verticalEnd })
    current = verticalEnd
  }
  return commands
}

function renderStepCommands(
  commands: StepCommand[],
  start: StepPoint,
  reversed: boolean,
): string {
  let path = reversed ? '' : `M ${formatNumber(start.x)} ${formatNumber(start.y)}`
  const ordered = reversed ? [...commands].reverse() : commands
  for (const command of ordered) {
    if (reversed) {
      if (command.kind === 'H') path += ` H ${formatNumber(command.from.x)}`
      else if (command.kind === 'V') path += ` V ${formatNumber(command.from.y)}`
      else {
        path += ` Q ${formatNumber(command.cx)} ${formatNumber(command.cy)} ${formatNumber(command.from.x)} ${formatNumber(command.from.y)}`
      }
      continue
    }
    if (command.kind === 'H') path += ` H ${formatNumber(command.x)}`
    else if (command.kind === 'V') path += ` V ${formatNumber(command.y)}`
    else path += ` Q ${formatNumber(command.cx)} ${formatNumber(command.cy)} ${formatNumber(command.x)} ${formatNumber(command.y)}`
  }
  return path
}

function buildStepPath(points: StepPoint[], rounded: boolean): string {
  if (!points.length) return ''
  return renderStepCommands(traceStepCommands(points, rounded), points[0]!, false)
}

function buildStepAreaPath(upper: StepPoint[], lower: StepPoint[], rounded: boolean): string {
  if (!upper.length || upper.length !== lower.length) return ''
  const lastIndex = upper.length - 1
  const upperCommands = traceStepCommands(upper, rounded)
  const lowerCommands = traceStepCommands(lower, rounded)
  let path = renderStepCommands(upperCommands, upper[0]!, false)
  path += ` V ${formatNumber(lower[lastIndex]!.y)}`
  path += renderStepCommands(lowerCommands, lower[0]!, true)
  return `${path} Z`
}

function buildLayerPaths(
  points: LayerPoint[],
  scale: (x: number, y: number) => { x: number; y: number },
  rounded: boolean,
): { areaPaths: string[]; linePaths: string[] } {
  const areaPaths: string[] = []
  const linePaths: string[] = []
  for (const segment of splitLayerSegments(points)) {
    if (segment.length < 2) continue
    const upper = segment.map((point) => scale(point.x, point.upper!))
    const lower = segment.map((point) => scale(point.x, point.lower!))
    linePaths.push(buildStepPath(upper, rounded))
    areaPaths.push(buildStepAreaPath(upper, lower, rounded))
  }
  return { areaPaths, linePaths }
}

function buildTotalPath(
  nodeValues: NodeValues[],
  side: Side,
  scale: (x: number, y: number) => { x: number; y: number },
  rounded: boolean,
): string {
  const paths: string[] = []
  let current: Array<{ x: number; y: number }> = []
  const flush = () => {
    if (current.length >= 2) {
      paths.push(buildStepPath(current, rounded))
    }
    current = []
  }
  for (const node of nodeValues) {
    const total = side === 'positive' ? node.totalPositive : node.totalNegative
    if (node.isBreak || total == null) {
      flush()
      continue
    }
    current.push(scale(node.x, total))
  }
  flush()
  return paths.join(' ')
}

function serviceLatestSample(service: StackMonitoringServiceSeries): ServiceResourceSample | null {
  return service.samples.length ? service.samples[service.samples.length - 1] : null
}

export function StackResourceStackedChart(props: {
  metric: StackChartMetric
  services: StackMonitoringServiceSeries[]
  historySamples: ServiceResourceSample[]
  liveOutages?: StackServiceOutage[]
  staleAfterSeconds?: number
  windowKey: ServiceResourceUsageWindow
  yFormatter: (value: number) => string
  emptyText: string
  hiddenServiceIds?: ReadonlySet<string>
  staleServiceIds?: ReadonlySet<string>
  unavailableServiceIds?: ReadonlySet<string>
  onToggleService?: (serviceId: string) => void
}) {
  const {
    metric,
    services,
    historySamples,
    liveOutages = [],
    staleAfterSeconds = 60,
    windowKey,
    yFormatter,
    emptyText,
    hiddenServiceIds = new Set<string>(),
    staleServiceIds = new Set<string>(),
    unavailableServiceIds = new Set<string>(),
    onToggleService,
  } = props
  const [hover, setHover] = useState<HoverState | null>(null)
  const [chartSize, setChartSize] = useState({ width: DEFAULT_CHART_WIDTH, height: DEFAULT_CHART_HEIGHT })
  const svgRef = useRef<SVGSVGElement | null>(null)
  const bidirectional = isBidirectionalMetric(metric)
  const rounded = metric !== 'pids'
  const historyGaps = useMemo(
    () =>
      deriveResourceGapIntervals(
        historySamples.map((sample) => ({ sampledAt: sample.sampledAt })),
        null,
      ),
    [historySamples],
  )
  const liveGaps = useMemo(
    () =>
      mergeResourceGaps(
        liveOutages
          .filter((outage) => Number.isFinite(outage.start) && Number.isFinite(outage.end) && outage.end > outage.start)
          .map((outage) => ({
            start: outage.start,
            end: outage.end,
            kind: 'unavailable' as const,
            missingSamples: 2,
          })),
      ),
    [liveOutages],
  )
  const baseCadence = useMemo(() => {
    const historyCadence = computeSampleCadence(historySamples)
    if (historyCadence != null) return historyCadence
    return computeSampleCadence(services.flatMap((service) => service.samples))
  }, [historySamples, services])
  const visibleFullServices = useMemo(
    () => services.filter((service) => !hiddenServiceIds.has(service.serviceId)),
    [hiddenServiceIds, services],
  )
  const stackedFullServices = useMemo(
    () =>
      visibleFullServices.filter((service) =>
        service.samples.some((sample) => {
          const pair = metricValuePair(sample, metric)
          return pair.positive != null || pair.negative != null
        }),
      ),
    [metric, visibleFullServices],
  )
  const visibleRange = useMemo(() => {
    let minX = Number.POSITIVE_INFINITY
    let maxX = Number.NEGATIVE_INFINITY
    for (const service of visibleFullServices) {
      for (const sample of service.samples) {
        const ts = parseSampleTs(sample)
        if (ts == null) continue
        if (ts < minX) minX = ts
        if (ts > maxX) maxX = ts
      }
    }
    return Number.isFinite(minX) && Number.isFinite(maxX) ? { minX, maxX } : null
  }, [visibleFullServices])
  const serviceGapsByService = useMemo(() => {
    const map = new Map<string, ResourceGapInterval[]>()
    const maxX = visibleRange?.maxX ?? null
    const staleMs = Math.max(0, staleAfterSeconds) * 1000
    for (const service of stackedFullServices) {
      const serviceGaps: ResourceGapInterval[] = []
      serviceGaps.push(...deriveResourceGapIntervals(service.samples, null, baseCadence ?? undefined))
      for (const outage of liveOutages) {
        if (outage.serviceId !== service.serviceId) continue
        if (!Number.isFinite(outage.start) || !Number.isFinite(outage.end) || outage.end <= outage.start) continue
        serviceGaps.push({ start: outage.start, end: outage.end, kind: 'unavailable', missingSamples: 2 })
      }
      if (maxX != null && service.samples.length) {
        const lastTs = parseSampleTs(service.samples[service.samples.length - 1]!)
        if (lastTs != null) {
          const threshold = staleServiceIds.has(service.serviceId)
            ? 0
            : Math.max((baseCadence ?? 0) * 1.5, staleMs)
          const tailStart = lastTs + threshold
          if (tailStart < maxX) {
            const missingSamples =
              baseCadence && baseCadence > 0
                ? Math.max(1, Math.round((maxX - lastTs) / baseCadence) - 1)
                : 1
            serviceGaps.push({ start: tailStart, end: maxX, kind: 'unavailable', missingSamples })
          }
        }
      }
      map.set(service.serviceId, mergeResourceGaps(serviceGaps))
    }
    return map
  }, [baseCadence, liveOutages, stackedFullServices, staleAfterSeconds, staleServiceIds, visibleRange])
  const allServiceGaps = useMemo(
    () => Array.from(serviceGapsByService.values()).flat(),
    [serviceGapsByService],
  )
  const gaps = useMemo(
    () => mergeResourceGaps([...historyGaps, ...liveGaps, ...allServiceGaps]),
    [allServiceGaps, historyGaps, liveGaps],
  )
  const gapBoundaries = useMemo(
    () => gaps.flatMap((gap) => [gap.start, gap.end]),
    [gaps],
  )
  const chartServices = useMemo(
    () => downsampleStackChartServices(services, gapBoundaries),
    [gapBoundaries, services],
  )

  const seriesByService = useMemo(() => {
    const map = new Map<string, SeriesLookup>()
    for (const service of chartServices) {
      const byTime = new Map<number, ServiceResourceSample>()
      for (const sample of service.samples) {
        const ts = parseSampleTs(sample)
        if (ts != null) byTime.set(ts, sample)
      }
      const entries = Array.from(byTime.entries()).sort(([left], [right]) => left - right)
      map.set(service.serviceId, {
        timestamps: entries.map(([ts]) => ts),
        samples: entries.map(([, sample]) => sample),
      })
    }
    return map
  }, [chartServices])

  const visibleServices = useMemo(
    () => chartServices.filter((service) => !hiddenServiceIds.has(service.serviceId)),
    [chartServices, hiddenServiceIds],
  )
  const stackedServiceIds = useMemo(
    () => new Set(stackedFullServices.map((service) => service.serviceId)),
    [stackedFullServices],
  )
  const stackedServices = useMemo(
    () => visibleServices.filter((service) => stackedServiceIds.has(service.serviceId)),
    [stackedServiceIds, visibleServices],
  )
  const nodes = useMemo(
    () => (visibleRange ? buildNodes(chartServices, gaps, visibleRange) : []),
    [chartServices, gaps, visibleRange],
  )

  const nodeValues = useMemo<NodeValues[]>(() => {
    return nodes.map((node) => {
      const positiveValues: Array<number | null> = []
      const negativeValues: Array<number | null> = []
      let completePositive = !node.isBreak
      let completeNegative = !node.isBreak
      let totalPositive = 0
      let totalNegative = 0
      for (const service of stackedServices) {
        const sample = sampleForNode(service.serviceId, node, seriesByService, gaps)
        const pair = sample ? metricValuePair(sample, metric) : { positive: null, negative: null }
        positiveValues.push(pair.positive)
        negativeValues.push(pair.negative)
        if (pair.positive == null) completePositive = false
        else totalPositive += pair.positive
        if (pair.negative == null) completeNegative = false
        else totalNegative += pair.negative
      }
      return {
        x: node.x,
        isBreak: node.isBreak,
        positiveValues,
        negativeValues,
        completePositive,
        completeNegative,
        totalPositive: completePositive ? totalPositive : null,
        totalNegative: completeNegative ? totalNegative : null,
      }
    })
  }, [gaps, metric, nodes, seriesByService, stackedServices])

  const positiveLayers = useMemo(
    () => buildLayerPoints(nodeValues, stackedServices, 'positive'),
    [nodeValues, stackedServices],
  )
  const negativeLayers = useMemo(
    () =>
      bidirectional
        ? buildLayerPoints(nodeValues, stackedServices, 'negative')
        : new Map<string, LayerPoint[]>(),
    [bidirectional, nodeValues, stackedServices],
  )

  const realNodes = useMemo(() => nodes.filter((node) => !node.isBreak), [nodes])
  const nodeValuesByX = useMemo(
    () => new Map(nodeValues.filter((node) => !node.isBreak).map((node) => [node.x, node])),
    [nodeValues],
  )
  const hasAnyData = useMemo(
    () =>
      chartServices.some((service) =>
        service.samples.some((sample) => {
          const pair = metricValuePair(sample, metric)
          return pair.positive != null || pair.negative != null
        }),
      ),
    [chartServices, metric],
  )
  const hasVisibleData = stackedServices.length > 0
  const emptyMessage =
    !hasAnyData
      ? emptyText
      : visibleServices.length === 0
        ? '已隐藏全部服务'
        : !hasVisibleData
          ? emptyText
          : null

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const measure = () => {
      const rect = svg.getBoundingClientRect()
      const width = Math.max(240, Math.round(rect.width))
      const height = Math.max(160, Math.round(rect.height))
      setChartSize((previous) =>
        previous.width === width && previous.height === height ? previous : { width, height },
      )
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(svg)
    return () => observer.disconnect()
  }, [emptyMessage])

  const chartBox = useMemo(
    () => buildChartBox(chartSize.width, chartSize.height),
    [chartSize.height, chartSize.width],
  )

  const domain = useMemo(() => {
    if (!realNodes.length) {
      return { xMin: 0, xMax: 1000, yMin: 0, yMax: 1 }
    }
    const xMin = realNodes[0]!.x
    const rawXMax = realNodes[realNodes.length - 1]!.x
    const xMax = rawXMax > xMin ? rawXMax : xMin + 1000
    let maxPositive = 0
    let minNegative = 0
    for (const node of nodeValues) {
      if (node.isBreak) continue
      if (node.totalPositive != null && node.totalPositive > maxPositive) {
        maxPositive = node.totalPositive
      }
      if (node.totalNegative != null && node.totalNegative < minNegative) {
        minNegative = node.totalNegative
      }
    }
    const span = Math.max(maxPositive, Math.abs(minNegative), 1)
    const yMax = span * 1.08
    return {
      xMin,
      xMax,
      yMin: bidirectional ? -yMax : 0,
      yMax,
    }
  }, [bidirectional, nodeValues, realNodes])

  const scale = useMemo(
    () => (x: number, y: number) => ({
      x: chartBox.left + ((x - domain.xMin) / Math.max(1, domain.xMax - domain.xMin)) * chartBox.width,
      y:
        chartBox.top +
        chartBox.height -
        ((y - domain.yMin) / Math.max(1e-6, domain.yMax - domain.yMin)) * chartBox.height,
    }),
    [chartBox, domain],
  )

  const seriesPaths = useMemo(
    () =>
      visibleServices.map((service) => {
        const colorIndex = services.findIndex((item) => item.serviceId === service.serviceId)
        const color = STACK_CHART_COLORS[colorIndex % STACK_CHART_COLORS.length]
        const positive = buildLayerPaths(positiveLayers.get(service.serviceId) ?? [], scale, rounded)
        const negative = bidirectional
          ? buildLayerPaths(negativeLayers.get(service.serviceId) ?? [], scale, rounded)
          : { areaPaths: [], linePaths: [] }
        return { service, color, positive, negative }
      }),
    [bidirectional, negativeLayers, positiveLayers, rounded, scale, services, visibleServices],
  )

  const totalPositivePath = useMemo(
    () => buildTotalPath(nodeValues, 'positive', scale, rounded),
    [nodeValues, rounded, scale],
  )
  const totalNegativePath = useMemo(
    () =>
      bidirectional
        ? buildTotalPath(nodeValues, 'negative', scale, rounded)
        : '',
    [bidirectional, nodeValues, rounded, scale],
  )

  const gridTicks = bidirectional ? [-1, -0.5, 0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]
  const hoverX = useMemo(() => {
    if (!hover) return null
    const x = scale(hover.timestamp, 0).x
    return Math.max(chartBox.left, Math.min(chartBox.left + chartBox.width, x))
  }, [chartBox, hover, scale])
  const hoverPercent = hoverX != null ? (hoverX / chartSize.width) * 100 : 50
  const hoverEdgeClass = hoverPercent > 78 ? ' edgeRight' : hoverPercent < 22 ? ' edgeLeft' : ''

  const handlePointerMove = (event: ReactPointerEvent<SVGRectElement>) => {
    if (!realNodes.length) return
    const svg = event.currentTarget.ownerSVGElement
    if (!svg) return
    const screenPoint = svg.createSVGPoint()
    screenPoint.x = event.clientX
    screenPoint.y = event.clientY
    const screenTransform = svg.getScreenCTM()
    if (!screenTransform) return
    const svgX = screenPoint.matrixTransform(screenTransform.inverse()).x
    const boundedX = Math.max(chartBox.left, Math.min(chartBox.left + chartBox.width, svgX))
    const timestamp =
      domain.xMin + ((boundedX - chartBox.left) / chartBox.width) * (domain.xMax - domain.xMin)
    const gap = gaps.find((candidate) => timestamp >= candidate.start && timestamp <= candidate.end)
    if (gap) {
      setHover({ kind: 'gap', timestamp, gap })
      return
    }
    const nearest = realNodes[findNearestNodeIndex(realNodes, timestamp)]
    if (!nearest) {
      setHover(null)
      return
    }
    setHover({ kind: 'sample', timestamp: nearest.x })
  }

  const moveHover = (direction: -1 | 1) => {
    if (!realNodes.length) return
    const currentIndex =
      hover?.kind === 'sample' ? realNodes.findIndex((node) => node.x === hover.timestamp) : -1
    const nextIndex =
      currentIndex < 0
        ? direction > 0
          ? 0
          : realNodes.length - 1
        : Math.min(realNodes.length - 1, Math.max(0, currentIndex + direction))
    const node = realNodes[nextIndex]
    if (node) setHover({ kind: 'sample', timestamp: node.x })
  }

  const handleKeyDown = (event: ReactKeyboardEvent<SVGRectElement>) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      moveHover(event.key === 'ArrowRight' ? 1 : -1)
      return
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      const node = event.key === 'Home' ? realNodes[0] : realNodes[realNodes.length - 1]
      if (node) setHover({ kind: 'sample', timestamp: node.x })
      return
    }
    if (event.key === 'Escape') setHover(null)
  }

  const handleFocus = () => {
    if (hover) return
    const node = realNodes[realNodes.length - 1]
    if (node) setHover({ kind: 'sample', timestamp: node.x })
  }

  const hoverRows = useMemo(() => {
    if (!hover || hover.kind !== 'sample') return []
    const node = nodeValuesByX.get(hover.timestamp)
    return stackedServices
      .map((service, index) => {
        return {
          service,
          colorIndex: services.findIndex((item) => item.serviceId === service.serviceId),
          positive: node?.positiveValues[index] ?? null,
          negative: node?.negativeValues[index] ?? null,
        }
      })
      .sort((left, right) => {
        const leftValue = Math.max(left.positive ?? 0, Math.abs(left.negative ?? 0))
        const rightValue = Math.max(right.positive ?? 0, Math.abs(right.negative ?? 0))
        return rightValue - leftValue
      })
  }, [hover, nodeValuesByX, services, stackedServices])

  const hoverTotals = useMemo(() => {
    const node = hover?.kind === 'sample' ? nodeValuesByX.get(hover.timestamp) : undefined
    return {
      positive: node?.completePositive ? node.totalPositive : null,
      negative: node?.completeNegative ? node.totalNegative : null,
      incompletePositive: Boolean(node && !node.completePositive),
      incompleteNegative: Boolean(node && !node.completeNegative),
    }
  }, [hover, nodeValuesByX])

  const zeroY = scale(domain.xMin, 0).y
  const sideLabel = metric === 'network' ? { positive: 'RX', negative: 'TX' } : { positive: 'Read', negative: 'Write' }
  const hoverPositiveText =
    hoverTotals.positive == null
      ? hoverTotals.incompletePositive
        ? '--（部分服务无数据）'
        : '--'
      : yFormatter(hoverTotals.positive)
  const hoverNegativeText =
    hoverTotals.negative == null
      ? hoverTotals.incompleteNegative
        ? '--（部分服务无数据）'
        : '--'
      : yFormatter(Math.abs(hoverTotals.negative))

  return (
    <div className="svcResourceChart stackResourceChart" data-stack-resource-chart={metric}>
      {emptyMessage ? (
        <div className="svcResourceChartEmpty">{emptyMessage}</div>
      ) : (
        <>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${chartSize.width} ${chartSize.height}`}
            className="svcResourceChartSvg stackResourceChartSvg"
            role="img"
            aria-label="Stack 资源堆叠图"
          >
            <rect
              className="svcResourcePlotBackdrop"
              height={chartBox.height}
              rx={20}
              width={chartBox.width}
              x={chartBox.left}
              y={chartBox.top}
            />
            {gaps
              .filter(
                (gap) =>
                  gap.kind === 'unavailable' &&
                  isContinuousResourceGap(gap) &&
                  gap.end >= domain.xMin &&
                  gap.start <= domain.xMax,
              )
              .map((gap) => {
                const startX = scale(Math.max(gap.start, domain.xMin), 0).x
                const endX = scale(Math.min(gap.end, domain.xMax), 0).x
                return (
                  <rect
                    key={`stack-gap-${gap.start}-${gap.end}`}
                    className="svcResourceGap svcResourceGapWarning"
                    data-gap-kind="unavailable"
                    data-missing-samples={gap.missingSamples}
                    height={chartBox.height}
                    width={Math.max(1, endX - startX)}
                    x={startX}
                    y={chartBox.top}
                  >
                    <title>监控采样连续缺失</title>
                  </rect>
                )
              })}
            {gridTicks.map((tick) => {
              const value = tick * domain.yMax
              const y = scale(domain.xMin, value).y
              const label =
                value < 0
                  ? `−${yFormatter(Math.abs(value))}`
                  : value === 0
                    ? '0'
                    : yFormatter(value)
              return (
                <g key={`stack-grid-${tick}`}>
                  <line
                    x1={chartBox.left}
                    y1={y}
                    x2={chartBox.left + chartBox.width}
                    y2={y}
                    className={tick === 0 && bidirectional ? 'stackResourceZeroLine' : 'svcResourceGridLine'}
                  />
                  <text x={chartBox.left - 8} y={y + 4} className="svcResourceAxisLabel" textAnchor="end">
                    {label}
                  </text>
                </g>
              )
            })}
            {seriesPaths.map(({ service, color, positive, negative }) => {
              const hasPositive = positive.areaPaths.length > 0 || positive.linePaths.length > 0
              const hasNegative = negative.areaPaths.length > 0 || negative.linePaths.length > 0
              if (!hasPositive && !hasNegative) return null
              return (
                <g key={service.serviceId} style={{ color }} data-stack-resource-series={service.serviceId}>
                  {positive.areaPaths.map((path, index) => (
                    <path key={`pos-area-${index}`} d={path} className="stackResourceArea" />
                  ))}
                  {positive.linePaths.map((path, index) => (
                    <path key={`pos-line-${index}`} d={path} className="stackResourceAreaLine" />
                  ))}
                  {negative.areaPaths.map((path, index) => (
                    <path key={`neg-area-${index}`} d={path} className="stackResourceArea stackResourceAreaNegative" />
                  ))}
                  {negative.linePaths.map((path, index) => (
                    <path key={`neg-line-${index}`} d={path} className="stackResourceAreaLine" />
                  ))}
                </g>
              )
            })}
            <path
              d={totalPositivePath}
              className="stackResourceTotalLine"
            />
            {bidirectional ? (
              <path
                d={totalNegativePath}
                className="stackResourceTotalLine"
              />
            ) : null}
            {bidirectional ? (
              <line
                x1={chartBox.left}
                x2={chartBox.left + chartBox.width}
                y1={zeroY}
                y2={zeroY}
                className="stackResourceZeroLine"
              />
            ) : null}
            <text x={chartBox.left} y={chartSize.height - 10} className="svcResourceAxisLabel" textAnchor="start">
              {formatTime(domain.xMin)}
            </text>
            <text x={chartBox.left + chartBox.width} y={chartSize.height - 10} className="svcResourceAxisLabel" textAnchor="end">
              {formatTime(domain.xMax)}
            </text>
            {hover ? (
              <line
                className="svcResourceHoverLine"
                x1={hoverX ?? chartBox.left}
                x2={hoverX ?? chartBox.left}
                y1={chartBox.top}
                y2={chartBox.top + chartBox.height}
              />
            ) : null}
            <rect
              className="svcResourceHoverSurface"
              x={chartBox.left}
              y={chartBox.top}
              width={chartBox.width}
              height={chartBox.height}
              tabIndex={0}
              aria-label="查看 Stack 资源详情；使用左右方向键浏览样本"
              onBlur={() => setHover(null)}
              onFocus={handleFocus}
              onKeyDown={handleKeyDown}
              onPointerMove={handlePointerMove}
              onPointerLeave={() => setHover(null)}
            />
          </svg>
          {hover ? (
            <div
              className={`svcResourceHoverTooltip${hoverEdgeClass}`}
              data-hover-kind={hover.kind}
              role="tooltip"
              style={{ left: `${Math.max(3, Math.min(97, hoverPercent))}%` }}
            >
              <div className="svcResourceHoverTitle">
                {hover.kind === 'gap' ? '监控采样缺口' : 'Stack 资源详情'}
              </div>
              <div className="svcResourceHoverTime">{formatDateTime(hover.timestamp)}</div>
              {hover.kind === 'gap' ? (
                <div className="svcResourceHoverRows">
                  <div className="svcResourceHoverRow">
                    <span>区间</span>
                    <strong>
                      {formatTime(hover.gap.start)} 至 {formatTime(hover.gap.end)}
                    </strong>
                  </div>
                  <div className="svcResourceHoverRow">
                    <span>缺失样本</span>
                    <strong>{hover.gap.missingSamples} 个</strong>
                  </div>
                  <div className="svcResourceHoverRow">
                    <span>原因</span>
                    <strong>
                      {hover.gap.kind === 'service-stopped'
                        ? '服务未运行'
                        : isContinuousResourceGap(hover.gap)
                          ? '连续采样不可用'
                          : '偶发采样缺失'}
                    </strong>
                  </div>
                </div>
              ) : (
                <>
                  <div className="svcResourceHoverRows">
                    <div className="svcResourceHoverRow">
                      <span>Stack 总量</span>
                      <strong>
                        {bidirectional
                          ? `${sideLabel.positive} ${hoverPositiveText} · ${sideLabel.negative} ${hoverNegativeText}`
                          : hoverPositiveText}
                      </strong>
                    </div>
                  </div>
                  <div className="svcResourceHoverRows">
                    {hoverRows.map((row) => {
                      const color = STACK_CHART_COLORS[row.colorIndex % STACK_CHART_COLORS.length]
                      if (bidirectional) {
                        const positiveShare =
                          row.positive != null && hoverTotals.positive != null && hoverTotals.positive > 0
                            ? `${((row.positive / hoverTotals.positive) * 100).toFixed(1)}%`
                            : '--'
                        const negativeShare =
                          row.negative != null &&
                          hoverTotals.negative != null &&
                          Math.abs(hoverTotals.negative) > 0
                            ? `${((Math.abs(row.negative) / Math.abs(hoverTotals.negative)) * 100).toFixed(1)}%`
                            : '--'
                        return (
                          <div key={row.service.serviceId} className="svcResourceHoverRow">
                            <span className="stackResourceHoverService">
                              <span className="stackResourceLegendDot" style={{ backgroundColor: color }} />
                              {row.service.serviceName}
                            </span>
                            <strong>
                              {sideLabel.positive} {row.positive == null ? '--' : yFormatter(row.positive)} ({positiveShare}) ·{' '}
                              {sideLabel.negative}{' '}
                              {row.negative == null ? '--' : yFormatter(Math.abs(row.negative))} ({negativeShare})
                            </strong>
                          </div>
                        )
                      }
                      const share =
                        row.positive != null && hoverTotals.positive != null && hoverTotals.positive > 0
                          ? `${((row.positive / hoverTotals.positive) * 100).toFixed(1)}%`
                          : '--'
                      return (
                        <div key={row.service.serviceId} className="svcResourceHoverRow">
                          <span className="stackResourceHoverService">
                            <span className="stackResourceLegendDot" style={{ backgroundColor: color }} />
                            {row.service.serviceName}
                          </span>
                          <strong>
                            {row.positive == null ? '--' : yFormatter(row.positive)} ({share})
                          </strong>
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
            </div>
          ) : null}
        </>
      )}
      <div className="svcResourceLegend stackResourceLegend" aria-label="Stack 服务图例">
        {services.map((service, index) => {
          const unavailable = unavailableServiceIds.has(service.serviceId)
          const stale = staleServiceIds.has(service.serviceId)
          const latest = stale || unavailable ? null : serviceLatestSample(service)
          const pair = latest ? metricValuePair(latest, metric) : { positive: null, negative: null }
          const color = STACK_CHART_COLORS[index % STACK_CHART_COLORS.length]
          const hidden = hiddenServiceIds.has(service.serviceId)
          const value = bidirectional
            ? `${sideLabel.positive} ${pair.positive == null ? '--' : yFormatter(pair.positive)} · ${sideLabel.negative} ${
                pair.negative == null ? '--' : yFormatter(Math.abs(pair.negative))
              }`
            : pair.positive == null
              ? '--'
              : yFormatter(pair.positive)
          return (
            <button
              key={service.serviceId}
              type="button"
              className={hidden ? 'svcResourceLegendItem stackResourceLegendItem isHidden' : 'svcResourceLegendItem stackResourceLegendItem'}
              aria-pressed={!hidden}
              title={hidden ? `显示 ${service.serviceName}` : `隐藏 ${service.serviceName}`}
              onClick={() => onToggleService?.(service.serviceId)}
            >
              <span className="svcResourceLegendDot stackResourceLegendDot" style={{ backgroundColor: color }} />
              <span className="svcResourceLegendLabel">{service.serviceName}</span>
              <span className="svcResourceLegendValue">{value}</span>
            </button>
          )
        })}
      </div>
      <div className="stackResourceChartFoot">
        {windowKey === '7d' || windowKey === '30d' ? '长时间窗口展示桶均值，不叠加实时原始点。' : '短时间窗口叠加页面打开后的 1 秒实时样本。'}
      </div>
    </div>
  )
}
