import { useMemo, useState } from 'react'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { ServiceResourceSample, ServiceResourceUsageWindow } from '../api'
import { AsyncDataRegion, AsyncDataSkeleton } from './AsyncDataRegion'
import type { AsyncDataPhase } from '../asyncData'
import { navigate, href } from '../routes'
import { StackResourceStackedChart, type StackChartMetric } from './StackResourceStackedChart'
import {
  RESOURCE_WINDOW_META_LABELS,
  RESOURCE_WINDOW_OPTIONS,
} from '../pages/useServiceDetailResourceMonitor'
import type {
  StackResourceMonitorPanelState,
  StackResourceMonitorSummary,
} from '../pages/useStackDetailResourceMonitor'

const TAB_OPTIONS: Array<{ key: StackChartMetric; label: string }> = [
  { key: 'cpu', label: 'CPU' },
  { key: 'memory', label: '内存' },
  { key: 'network', label: '网络' },
  { key: 'disk', label: '磁盘 I/O' },
  { key: 'pids', label: 'PIDs' },
]

const METRIC_PANEL_COPY: Record<StackChartMetric, { title: string; description: string; currentLabel: string }> = {
  cpu: {
    title: 'CPU 占用堆叠',
    description: '按服务拆分 Stack 总 CPU 占用；总量为各服务之和，可超过 100%。',
    currentLabel: '当前 Stack CPU',
  },
  memory: {
    title: '内存占用堆叠',
    description: '按服务拆分 Stack 总内存；上限只汇总提供正数限额的服务。',
    currentLabel: '当前 Stack 内存',
  },
  network: {
    title: '网络吞吐堆叠',
    description: '正半轴为下载（RX），负半轴为上传（TX），两侧分别按服务堆叠。',
    currentLabel: '当前 Stack 网络',
  },
  disk: {
    title: '磁盘 I/O 堆叠',
    description: '正半轴为读取（Read），负半轴为写入（Write），两侧分别按服务堆叠。',
    currentLabel: '当前 Stack 磁盘 I/O',
  },
  pids: {
    title: '进程数量堆叠',
    description: '按服务拆分 Stack 容器进程数合计。',
    currentLabel: '当前 Stack PIDs',
  },
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes)) return '--'
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }
  return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`
}

function formatRate(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '--'
  return `${formatBytes(value)}/s`
}

function formatCount(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '--'
  return `${Math.round(value)}`
}

function formatPercent(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '--'
  return `${value.toFixed(1)}%`
}

function formatMemorySummary(sample: ServiceResourceSample | null): string {
  if (!sample || sample.memUsedBytes == null) return '--'
  if (sample.memLimitBytes == null || sample.memLimitBytes <= 0) return formatBytes(sample.memUsedBytes)
  return `${formatBytes(sample.memUsedBytes)} / ${formatBytes(sample.memLimitBytes)}`
}

function formatSampleTime(sample: ServiceResourceSample | null): string {
  const ts = sample ? Date.parse(sample.sampledAt) : Number.NaN
  return Number.isFinite(ts)
    ? new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '暂无样本'
}

function metricYFormatter(metric: StackChartMetric): (value: number) => string {
  if (metric === 'cpu') return (value) => `${value.toFixed(0)}%`
  if (metric === 'memory') return (value) => formatBytes(value)
  if (metric === 'network' || metric === 'disk') return (value) => formatRate(value)
  return (value) => `${Math.round(value)}`
}

export function StackResourcePanel(props: {
  monitor: StackResourceMonitorPanelState
  summary: StackResourceMonitorSummary
  missing?: boolean
  archived?: boolean
}) {
  const { monitor, summary, missing = false, archived = false } = props
  const {
    windowKey,
    services,
    sampleCount,
    latestSample,
    historySamples,
    liveOutages,
    streamEligible,
    historyLoading,
    historyLoaded,
    historyTrigger,
    historyError,
    monitorDisabled,
    streamState,
    streamError,
    isPageVisible,
    readonly: effectiveReadonly,
    isOnline,
    staleAfterSeconds,
    onWindowChange,
    onRetry,
  } = monitor
  const [metricTab, setMetricTab] = useState<StackChartMetric>('cpu')
  const [hiddenServiceIds, setHiddenServiceIds] = useState<Set<string>>(() => new Set())
  const isAggregatedWindow = windowKey === '7d' || windowKey === '30d'
  const displayLatestSample = summary.aggregate ?? latestSample
  const stale = summary.stale
  const currentSample = stale || missing || monitorDisabled || !summary.aggregate ? null : summary.aggregate
  const summaryAggregate = stale || missing || monitorDisabled ? null : summary.aggregate
  const factsVisible = !missing && !monitorDisabled

  const toggleService = (serviceId: string) => {
    setHiddenServiceIds((previous) => {
      const next = new Set(previous)
      if (next.has(serviceId)) next.delete(serviceId)
      else next.add(serviceId)
      return next
    })
  }

  const streamStatusLabel = missing
    ? '缺失 Stack（只读）'
    : archived
      ? '已归档（只读）'
      : monitorDisabled
        ? '监控关闭'
        : effectiveReadonly
          ? '离线缓存（只读）'
          : stale
            ? '样本过期（只读）'
            : isAggregatedWindow
              ? '聚合历史（只读）'
              : streamState === 'live'
                ? '实时连接中（1s）'
                : streamState === 'connecting'
                  ? '正在建立实时连接…'
                  : streamState === 'reconnecting'
                    ? '连接中断，正在重连…'
                    : isPageVisible
                      ? '未连接'
                      : '页面不可见，实时连接已暂停'

  const streamBadge = useMemo(() => {
    if (missing) return { label: '记录缺失', className: 'svcResourceStatusWarn' }
    if (archived) return { label: '已归档', className: 'svcResourceStatusIdle' }
    if (monitorDisabled) return { label: '监控关闭', className: 'svcResourceStatusWarn' }
    if (effectiveReadonly) return { label: '本地缓存', className: 'svcResourceStatusIdle' }
    if (streamError) return { label: '实时异常', className: 'svcResourceStatusBad' }
    if (summary.stale) return { label: '样本过期', className: 'svcResourceStatusWarn' }
    if (isAggregatedWindow) return { label: '聚合历史', className: 'svcResourceStatusIdle' }
    if (streamState === 'live') return { label: '实时在线', className: 'svcResourceStatusLive' }
    if (streamState === 'connecting' || streamState === 'reconnecting') {
      return {
        label: streamState === 'connecting' ? '建立连接' : '正在重连',
        className: 'svcResourceStatusSync',
      }
    }
    if (!isPageVisible) return { label: '已暂停', className: 'svcResourceStatusIdle' }
    return { label: '未连接', className: 'svcResourceStatusIdle' }
  }, [
    archived,
    effectiveReadonly,
    isAggregatedWindow,
    isPageVisible,
    missing,
    monitorDisabled,
    streamError,
    streamState,
    summary.stale,
  ])

  const activeMetric = TAB_OPTIONS.find((item) => item.key === metricTab) ?? TAB_OPTIONS[0]!
  const activeMetricCopy = METRIC_PANEL_COPY[metricTab]
  const yFormatter = useMemo(() => metricYFormatter(metricTab), [metricTab])
  const chartCurrentValue =
    metricTab === 'cpu'
      ? formatPercent(currentSample?.cpuPercent ?? null)
      : metricTab === 'memory'
        ? formatMemorySummary(currentSample)
        : metricTab === 'network'
          ? `↓ ${formatRate(currentSample?.netRxRateBps ?? null)} · ↑ ${formatRate(currentSample?.netTxRateBps ?? null)}`
          : metricTab === 'disk'
            ? `R ${formatRate(currentSample?.blockReadRateBps ?? null)} · W ${formatRate(currentSample?.blockWriteRateBps ?? null)}`
            : formatCount(currentSample?.pids ?? null)

  const sampleUnit = effectiveReadonly
    ? '已缓存'
    : isAggregatedWindow
      ? '聚合桶'
      : archived
        ? '历史样本'
        : '样本（含实时点）'
  const historyPhase: AsyncDataPhase =
    !isOnline && sampleCount === 0 && !monitorDisabled
      ? 'offline'
      : historyError
        ? 'error'
        : historyLoading
          ? historyLoaded
            ? 'refreshing'
            : 'initial-loading'
          : !historyLoaded && !monitorDisabled && !missing
            ? 'initial-loading'
          : sampleCount === 0
            ? 'ready-empty'
            : 'ready-data'
  const chartContext = historyLoading
    ? `${RESOURCE_WINDOW_META_LABELS[windowKey]} · 正在加载历史样本`
    : stale
      ? `${RESOURCE_WINDOW_META_LABELS[windowKey]} · 样本过期，不作为当前值`
    : sampleCount > 0
      ? `${RESOURCE_WINDOW_META_LABELS[windowKey]} · ${sampleCount} 个${sampleUnit}`
      : `${RESOURCE_WINDOW_META_LABELS[windowKey]} · 暂无${effectiveReadonly ? '缓存' : '历史或实时'}样本`

  const statCards = [
    {
      key: 'cpu',
      label: 'CPU',
      value: formatPercent(summaryAggregate?.cpuPercent ?? null),
      meta: stale
        ? '样本过期，暂不作为当前值'
        : `Stack 合计 · ${summary.dataServiceCount} 个服务有数据${
            summary.staleServiceCount > 0 ? ` · ${summary.staleServiceCount} 个服务样本过期` : ''
          }`,
      primary: true,
    },
    {
      key: 'memory',
      label: '内存',
      value: formatMemorySummary(summaryAggregate),
      meta: stale
        ? '样本过期，暂不作为当前值'
        : summary.noDataServiceCount > 0 && summary.staleServiceCount > 0
          ? `${summary.noDataServiceCount} 个服务无数据 · ${summary.staleServiceCount} 个服务样本过期`
          : summary.noDataServiceCount > 0
            ? `${summary.noDataServiceCount} 个服务无数据`
            : summary.staleServiceCount > 0
              ? `${summary.staleServiceCount} 个服务样本过期`
              : '已用 / 限额',
      primary: true,
    },
    {
      key: 'network',
      label: '网络速率',
      value: `↓ ${formatRate(summaryAggregate?.netRxRateBps ?? null)} · ↑ ${formatRate(summaryAggregate?.netTxRateBps ?? null)}`,
      meta: stale ? '样本过期，暂不作为当前值' : 'RX / TX 合计',
      primary: false,
    },
    {
      key: 'disk',
      label: '磁盘 I/O',
      value: `R ${formatRate(summaryAggregate?.blockReadRateBps ?? null)} · W ${formatRate(summaryAggregate?.blockWriteRateBps ?? null)}`,
      meta: stale ? '样本过期，暂不作为当前值' : 'Read / Write 合计',
      primary: false,
    },
    {
      key: 'pids',
      label: 'PIDs',
      value: formatCount(summaryAggregate?.pids ?? null),
      meta: stale ? '样本过期，暂不作为当前值' : '容器进程数合计',
      primary: false,
    },
  ]

  return (
    <div
      className="card svcResourceCard stackResourceCard"
      data-resource-window={windowKey}
      data-stack-resource-current-sampled-at={factsVisible ? displayLatestSample?.sampledAt ?? '' : ''}
      data-stack-resource-stream-eligible={streamEligible ? 'true' : 'false'}
      data-stack-resource-stream-state={streamState}
    >
      <div className="svcResourceHero">
        <div className="svcResourceEyebrow">Stack Observability</div>
        <div className="svcResourceHeroTop">
          <div className="svcResourceTitleBlock">
            <div className="title svcResourceTitle">资源监控</div>
            <div className="muted svcResourceSubtitle">
              {missing
                ? 'Stack 记录缺失，当前没有容器可监控。'
                : archived
                  ? 'Stack 已归档，监控为只读展示；恢复后才会恢复实时推送。'
                  : monitorDisabled
                    ? '资源监控已关闭，不建立实时连接。'
                    : effectiveReadonly
                      ? '当前展示最近一次缓存到本地的 Stack 监控快照；恢复联网后才会继续拉取历史并恢复实时推送。'
                      : stale
                        ? '当前样本已过期，仅展示历史曲线，不作为当前值。'
                        : isAggregatedWindow
                          ? '长时间窗口按时间桶展示各服务均值堆叠；不叠加实时原始点。'
                          : '历史样本按时间对齐后按服务堆叠；页面打开后会叠加 1 秒实时点，帮助判断各服务对 Stack 总量的贡献。'}
            </div>
          </div>

          <div className={`svcResourceStatusBadge ${streamBadge.className}`} role="status" aria-live="polite">
            <span className="svcResourceStatusDot" aria-hidden="true" />
            <span className="svcResourceStatusText">{streamBadge.label}</span>
          </div>
        </div>

        {factsVisible ? (
          <div className="svcResourceFacts" aria-label="Stack 监控面板概览">
            <div className="svcResourceFact">{RESOURCE_WINDOW_META_LABELS[windowKey]}</div>
            <div className="svcResourceFact">{historyLoading ? '加载样本中' : `${sampleCount} 个${sampleUnit}`}</div>
            <div className="svcResourceFact">最近更新 {formatSampleTime(displayLatestSample)}</div>
            <div className="svcResourceFact">
              有数据 {summary.dataServiceCount} · 无数据 {summary.noDataServiceCount}
              {summary.staleServiceCount > 0 ? ` · 过期 ${summary.staleServiceCount}` : ''}
            </div>
            {summary.stale ? <div className="svcResourceFact stackResourceStaleFact">样本过期</div> : null}
            {!summary.stale && summary.staleServiceCount > 0 ? (
              <div className="svcResourceFact stackResourceStaleFact">部分服务样本过期</div>
            ) : null}
          </div>
        ) : null}

        {streamError && !monitorDisabled && !effectiveReadonly && !missing && !archived ? (
          <div className="svcResourceSubtleAlert" role="alert">实时状态：{streamError}</div>
        ) : null}
        {summary.summaryError && !monitorDisabled && !effectiveReadonly && !missing ? (
          <div className="svcResourceSubtleAlert" role="alert">摘要状态：{summary.summaryError}</div>
        ) : null}
      </div>

      {missing ? (
        <div className="svcResourceNotice">
          <span>Stack 记录缺失，当前没有容器可监控。</span>
        </div>
      ) : monitorDisabled ? (
        <div className="svcResourceNotice">
          <span>资源监控已关闭，请在“系统设置 → 资源监控”中启用。</span>
          {!effectiveReadonly && isOnline ? (
            <a
              className="svcResourceNoticeAction"
              href={href({ name: 'settings', section: 'monitoring' })}
              onClick={(event) => {
                event.preventDefault()
                navigate({ name: 'settings', section: 'monitoring' })
              }}
            >
              前往系统设置
            </a>
          ) : null}
        </div>
      ) : (
        <>
          <div className="svcResourceStatGrid stackResourceStatGrid">
            {statCards.map((card) => (
              <div
                key={card.key}
                className={card.primary ? 'svcResourceStatCard svcResourceStatCardPrimary' : 'svcResourceStatCard'}
              >
                <div className="svcResourceStatLabel">{card.label}</div>
                <div className="svcResourceStatValue">{card.value}</div>
                <div className="svcResourceStatMeta">{card.meta}</div>
              </div>
            ))}
          </div>

          <Tabs
            className="svcResourceChartWrap stackResourceChartWrap"
            onValueChange={(value) => setMetricTab(value as StackChartMetric)}
            value={metricTab}
          >
            <div className="svcResourceToolbar stackResourceToolbar">
              <div className="svcResourceToolbarGroup">
                <div className="svcResourceToolbarLabel">监控指标</div>
                <TabsList className="svcResourceTabs" aria-label="Stack 监控指标切换">
                  {TAB_OPTIONS.map((tab) => (
                    <TabsTrigger
                      key={tab.key}
                      className={tab.key === metricTab ? 'svcResourceTab active' : 'svcResourceTab'}
                      value={tab.key}
                    >
                      {tab.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>

              <div className="svcResourceToolbarGroup svcResourceToolbarGroupWindow">
                <div className="svcResourceToolbarLabel">时间范围</div>
                {effectiveReadonly ? (
                  <div className="svcResourceWindowSwitch" aria-label="时间窗口切换">
                    <div className="svcResourceWindowBtn active" aria-disabled="true">
                      {RESOURCE_WINDOW_META_LABELS[windowKey]}
                    </div>
                  </div>
                ) : (
                  <ToggleGroup
                    className="svcResourceWindowSwitch"
                    type="single"
                    value={windowKey}
                    onValueChange={(value) => {
                      if (!value) return
                      onWindowChange(value as ServiceResourceUsageWindow)
                    }}
                    aria-label="时间窗口切换"
                  >
                    {RESOURCE_WINDOW_OPTIONS.map((option) => (
                      <ToggleGroupItem
                        key={option.key}
                        className={option.key === windowKey ? 'svcResourceWindowBtn active' : 'svcResourceWindowBtn'}
                        value={option.key}
                      >
                        {option.label}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                )}
              </div>
            </div>

            <AsyncDataRegion
              className="svcResourceChartStage"
              error={historyError}
              hasData={historyLoaded}
              label="正在刷新 Stack 监控历史"
              onRetry={onRetry}
              phase={historyPhase}
              skeleton={<AsyncDataSkeleton className="svcResourceChartLoadingSkeleton" lines={5} />}
              trigger={historyTrigger}
            >
              <div className="svcResourceChartStageHead">
                <div className="svcResourceChartTitleBlock">
                  <div className="svcResourceChartEyebrow">{activeMetric.label}</div>
                  <div className="svcResourceChartTitle">{activeMetricCopy.title}</div>
                  <div className="svcResourceChartDescription">{activeMetricCopy.description}</div>
                </div>

                <div className="svcResourceChartCurrentCard">
                  <div className="svcResourceChartCurrentLabel">{activeMetricCopy.currentLabel}</div>
                  <div className="svcResourceChartCurrentValue">{chartCurrentValue}</div>
                  <div className="svcResourceChartCurrentMeta">{chartContext}</div>
                </div>
              </div>

              <StackResourceStackedChart
                emptyText="当前窗口暂无可展示的 Stack 监控数据"
                hiddenServiceIds={hiddenServiceIds}
                historySamples={historySamples}
                liveOutages={liveOutages}
                metric={metricTab}
                onToggleService={toggleService}
                services={services}
                staleServiceIds={summary.staleServiceIds}
                staleAfterSeconds={staleAfterSeconds}
                unavailableServiceIds={summary.unavailableServiceIds}
                windowKey={windowKey}
                yFormatter={yFormatter}
              />
            </AsyncDataRegion>
          </Tabs>

          <div className="svcResourceStreamStatus">{streamStatusLabel}</div>
        </>
      )}
    </div>
  )
}
