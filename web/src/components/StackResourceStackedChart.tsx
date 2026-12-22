import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type {
  ServiceResourceSample,
  ServiceResourceUsageWindow,
  StackMonitoringServiceSeries,
} from '../api'
import {
  deriveResourceGapIntervals,
  isContinuousResourceGap,
  type ResourceGapInterval,
} from './resourceGapIntervals'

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
  | { kind: 'sample'; x: number; timestamp: number }
  | { kind: 'gap'; x: number; timestamp: number; gap: ResourceGapInterval }

type ValuePair = {
  positive: number | null
  negative: number | null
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

function sideValue(pair: ValuePair, side: Side): number | null {
  return side === 'positive' ? pair.positive : pair.negative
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
  const timestamps = new Set<number>()
  for (const service of services) {
    for (const sample of service.samples) {
      const ts = parseSampleTs(sample)
      if (ts != null) timestamps.add(ts)
    }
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
  for (const service of services) {
    let first: number | null = null
    let last: number | null = null
    for (const sample of service.samples) {
      const ts = parseSampleTs(sample)
      if (ts == null) continue
      if (first == null) first = ts
      last = ts
    }
    if (first != null) retained.add(first)
    if (last != null) retained.add(last)
  }
  return services.map((service) => ({
    ...service,
    samples: service.samples.filter((sample) => {
      const ts = parseSampleTs(sample)
      return ts != null && retained.has(ts)
    }),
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
      if (gap.start >= minX && gap.start <= maxX) nodes.push({ x: gap.start, isBreak: true })
    }
  }
  return nodes.sort((left, right) => left.x - right.x || Number(left.isBreak) - Number(right.isBreak))
}

function buildLayerPoints(
  nodes: ChartNode[],
  visibleServices: StackMonitoringServiceSeries[],
  samplesByService: Map<string, Map<number, ServiceResourceSample>>,
  metric: StackChartMetric,
  side: Side,
): Map<string, LayerPoint[]> {
  const result = new Map<string, LayerPoint[]>()
  for (const service of visibleServices) result.set(service.serviceId, [])
  for (const node of nodes) {
    let prefix = 0
    for (const service of visibleServices) {
      const sample = node.isBreak ? undefined : samplesByService.get(service.serviceId)?.get(node.x)
      const value = sample ? sideValue(metricValuePair(sample, metric), side) : null
      const lower = value == null ? null : prefix
      const upper = value == null ? null : prefix + value
      if (value != null) prefix += value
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
  nodes: ChartNode[],
  services: StackMonitoringServiceSeries[],
  samplesByService: Map<string, Map<number, ServiceResourceSample>>,
  metric: StackChartMetric,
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
  for (const node of nodes) {
    if (node.isBreak) {
      flush()
      continue
    }
    let total = 0
    let hasValue = false
    for (const service of services) {
      const sample = samplesByService.get(service.serviceId)?.get(node.x)
      const value = sample ? sideValue(metricValuePair(sample, metric), side) : null
      if (value == null) continue
      total += value
      hasValue = true
    }
    if (!hasValue) {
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
  windowKey: ServiceResourceUsageWindow
  yFormatter: (value: number) => string
  emptyText: string
  hiddenServiceIds?: ReadonlySet<string>
  staleServiceIds?: ReadonlySet<string>
  onToggleService?: (serviceId: string) => void
}) {
  const {
    metric,
    services,
    historySamples,
    windowKey,
    yFormatter,
    emptyText,
    hiddenServiceIds = new Set<string>(),
    staleServiceIds = new Set<string>(),
    onToggleService,
  } = props
  const [hover, setHover] = useState<HoverState | null>(null)
  const [chartSize, setChartSize] = useState({ width: DEFAULT_CHART_WIDTH, height: DEFAULT_CHART_HEIGHT })
  const svgRef = useRef<SVGSVGElement | null>(null)
  const bidirectional = isBidirectionalMetric(metric)
  const rounded = metric !== 'pids'
  const isAggregatedWindow = windowKey === '7d' || windowKey === '30d'
  const gaps = useMemo(
    () =>
      deriveResourceGapIntervals(
        historySamples.map((sample) => ({ sampledAt: sample.sampledAt })),
        null,
      ),
    [historySamples],
  )
  const gapBoundaries = useMemo(
    () => gaps.flatMap((gap) => [gap.start, gap.end]),
    [gaps],
  )
  const chartServices = useMemo(
    () =>
      isAggregatedWindow
        ? downsampleStackChartServices(services, gapBoundaries)
        : services,
    [gapBoundaries, isAggregatedWindow, services],
  )

  const samplesByService = useMemo(() => {
    const map = new Map<string, Map<number, ServiceResourceSample>>()
    for (const service of chartServices) {
      const byTime = new Map<number, ServiceResourceSample>()
      for (const sample of service.samples) {
        const ts = parseSampleTs(sample)
        if (ts != null) byTime.set(ts, sample)
      }
      map.set(service.serviceId, byTime)
    }
    return map
  }, [chartServices])

  const visibleServices = useMemo(
    () => chartServices.filter((service) => !hiddenServiceIds.has(service.serviceId)),
    [chartServices, hiddenServiceIds],
  )
  const visibleRange = useMemo(() => {
    let minX = Number.POSITIVE_INFINITY
    let maxX = Number.NEGATIVE_INFINITY
    for (const service of visibleServices) {
      for (const sample of service.samples) {
        const ts = parseSampleTs(sample)
        if (ts == null) continue
        if (ts < minX) minX = ts
        if (ts > maxX) maxX = ts
      }
    }
    return Number.isFinite(minX) && Number.isFinite(maxX) ? { minX, maxX } : null
  }, [visibleServices])
  const nodes = useMemo(
    () => (visibleRange ? buildNodes(chartServices, gaps, visibleRange) : []),
    [chartServices, gaps, visibleRange],
  )

  const positiveLayers = useMemo(
    () => buildLayerPoints(nodes, visibleServices, samplesByService, metric, 'positive'),
    [metric, nodes, samplesByService, visibleServices],
  )
  const negativeLayers = useMemo(
    () =>
      bidirectional
        ? buildLayerPoints(nodes, visibleServices, samplesByService, metric, 'negative')
        : new Map<string, LayerPoint[]>(),
    [bidirectional, metric, nodes, samplesByService, visibleServices],
  )

  const realNodes = useMemo(() => nodes.filter((node) => !node.isBreak), [nodes])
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
  const hasVisibleData = useMemo(
    () =>
      visibleServices.some((service) =>
        service.samples.some((sample) => {
          const pair = metricValuePair(sample, metric)
          return pair.positive != null || pair.negative != null
        }),
      ),
    [metric, visibleServices],
  )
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
    for (const node of realNodes) {
      let positive = 0
      let negative = 0
      for (const service of visibleServices) {
        const sample = samplesByService.get(service.serviceId)?.get(node.x)
        if (!sample) continue
        const pair = metricValuePair(sample, metric)
        if (pair.positive != null) positive += pair.positive
        if (pair.negative != null) negative += pair.negative
      }
      if (positive > maxPositive) maxPositive = positive
      if (negative < minNegative) minNegative = negative
    }
    const span = Math.max(maxPositive, Math.abs(minNegative), 1)
    const yMax = span * 1.08
    return {
      xMin,
      xMax,
      yMin: bidirectional ? -yMax : 0,
      yMax,
    }
  }, [bidirectional, metric, realNodes, samplesByService, visibleServices])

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
    () => buildTotalPath(nodes, visibleServices, samplesByService, metric, 'positive', scale, rounded),
    [metric, nodes, rounded, samplesByService, scale, visibleServices],
  )
  const totalNegativePath = useMemo(
    () =>
      bidirectional
        ? buildTotalPath(nodes, visibleServices, samplesByService, metric, 'negative', scale, rounded)
        : '',
    [bidirectional, metric, nodes, rounded, samplesByService, scale, visibleServices],
  )

  const gridTicks = bidirectional ? [-1, -0.5, 0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]
  const hoverPercent = hover ? (hover.x / chartSize.width) * 100 : 50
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
      setHover({ kind: 'gap', x: boundedX, timestamp, gap })
      return
    }
    let nearest = realNodes[0]
    let nearestDistance = Number.POSITIVE_INFINITY
    for (const node of realNodes) {
      const distance = Math.abs(node.x - timestamp)
      if (distance < nearestDistance) {
        nearest = node
        nearestDistance = distance
      }
    }
    if (!nearest) {
      setHover(null)
      return
    }
    setHover({
      kind: 'sample',
      x: scale(nearest.x, 0).x,
      timestamp: nearest.x,
    })
  }

  const hoverRows = useMemo(() => {
    if (!hover || hover.kind !== 'sample') return []
    return visibleServices
      .map((service) => {
        const sample = samplesByService.get(service.serviceId)?.get(hover.timestamp)
        const pair = sample ? metricValuePair(sample, metric) : { positive: null, negative: null }
        return {
          service,
          colorIndex: services.findIndex((item) => item.serviceId === service.serviceId),
          positive: pair.positive,
          negative: pair.negative,
        }
      })
      .sort((left, right) => {
        const leftValue = Math.max(left.positive ?? 0, Math.abs(left.negative ?? 0))
        const rightValue = Math.max(right.positive ?? 0, Math.abs(right.negative ?? 0))
        return rightValue - leftValue
      })
  }, [hover, metric, samplesByService, services, visibleServices])

  const hoverTotals = useMemo(() => {
    let positive = 0
    let negative = 0
    let hasPositive = false
    let hasNegative = false
    for (const row of hoverRows) {
      if (row.positive != null) {
        positive += row.positive
        hasPositive = true
      }
      if (row.negative != null) {
        negative += row.negative
        hasNegative = true
      }
    }
    return {
      positive: hasPositive ? positive : null,
      negative: hasNegative ? negative : null,
    }
  }, [hoverRows])

  const zeroY = scale(domain.xMin, 0).y
  const sideLabel = metric === 'network' ? { positive: 'RX', negative: 'TX' } : { positive: 'Read', negative: 'Write' }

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
                x1={hover.x}
                x2={hover.x}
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
              aria-label="悬浮查看 Stack 资源详情"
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
                          ? `${sideLabel.positive} ${hoverTotals.positive == null ? '--' : yFormatter(hoverTotals.positive)} · ${sideLabel.negative} ${
                              hoverTotals.negative == null ? '--' : yFormatter(Math.abs(hoverTotals.negative))
                            }`
                          : hoverTotals.positive == null
                            ? '--'
                            : yFormatter(hoverTotals.positive)}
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
          const stale = staleServiceIds.has(service.serviceId)
          const latest = stale ? null : serviceLatestSample(service)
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
