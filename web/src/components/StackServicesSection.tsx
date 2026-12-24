import { useEffect, useState } from 'react'
import type { Service, ServiceResourceSample } from '../api'
import { resolveCandidateVersionState } from '../candidateVersionState'
import { CurrentVersionPopover } from './CurrentVersionPopover'
import { VersionTagsPopover } from './VersionTagsPopover'
import { Mono, Pill } from '../ui'
import { currentHref, navigate } from '../routes'
import { policyActionLabel, policyActionTone } from './AutoUpdatePolicyResultCard'
import { serviceRowStatus, statusLabel, type RowStatus } from '../updateStatus'

function hasPolicyAction(policy: Service['autoUpdate']): boolean {
  return Boolean(policy && policy.policyStatus !== 'not_evaluated')
}

function statusTone(status: RowStatus): 'ok' | 'warn' | 'bad' | 'muted' | 'info' {
  if (status === 'updatable') return 'ok'
  if (status === 'archMismatch' || status === 'hint') return 'warn'
  if (status === 'blocked') return 'bad'
  return 'muted'
}

function lifecycleLabel(state: Service['lifecycleState']): string {
  if (state === 'running') return '运行中'
  if (state === 'stopped') return '已停止'
  if (state === 'partial') return '部分运行'
  return '未知'
}

function formatCpu(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '--'
  return `${value.toFixed(1)}%`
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

function formatMemory(sample: ServiceResourceSample | null | undefined): string {
  if (!sample || sample.memUsedBytes == null) return '--'
  if (sample.memLimitBytes == null || sample.memLimitBytes <= 0) return formatBytes(sample.memUsedBytes)
  return `${formatBytes(sample.memUsedBytes)} / ${formatBytes(sample.memLimitBytes)}`
}

export function StackServicesSection(props: {
  stackId: string
  services: Service[]
  missing?: boolean
  archived?: boolean
  monitorDisabled?: boolean
  stale?: boolean
  staleServiceIds?: ReadonlySet<string>
  staleAfterSeconds?: number
  latestByService: Record<string, ServiceResourceSample | null>
}) {
  const {
    stackId,
    services,
    missing = false,
    archived = false,
    monitorDisabled = false,
    stale = false,
    staleServiceIds = new Set<string>(),
    staleAfterSeconds = 60,
    latestByService,
  } = props
  const visibleServices = services.filter((service) => !service.archived)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const update = () => setNow(Date.now())
    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [])
  const staleThresholdMs = Math.max(0, staleAfterSeconds) * 1000
  const isSampleStale = (sample: ServiceResourceSample | null): boolean => {
    if (!sample) return false
    const ts = Date.parse(sample.sampledAt)
    if (!Number.isFinite(ts)) return true
    return now - ts > staleThresholdMs
  }
  const anyServiceStale = visibleServices.some(
    (service) =>
      !archived &&
      (staleServiceIds.has(service.id) || isSampleStale(latestByService[service.id] ?? null)),
  )
  const anyServiceNoData = visibleServices.some(
    (service) => !staleServiceIds.has(service.id) && latestByService[service.id] == null,
  )

  if (visibleServices.length === 0) {
    return (
      <div className="card stackServicesCard">
        <div className="title">服务</div>
        <div className="muted stackServicesEmpty">
          {missing ? '该 Stack 记录缺失，没有可展示的服务。' : '当前 Stack 没有未归档服务。'}
        </div>
      </div>
    )
  }

  return (
    <div className="card stackServicesCard">
      <div className="stackServicesHead">
        <div>
          <div className="title">服务</div>
          <div className="muted">
            {missing
              ? '当前 Stack 记录缺失，仅展示可识别的只读服务。'
              : '当前 Stack 内未归档服务；点击整行进入服务详情。'}
          </div>
        </div>
        {missing ? <Pill tone="bad">missing</Pill> : null}
      </div>

      <div className="stackServicesTable" role="table" aria-label="Stack 服务列表">
        <div className="stackServicesHeader" role="row">
          <div role="columnheader">服务</div>
          <div role="columnheader">当前镜像 tag</div>
          <div role="columnheader">CPU</div>
          <div role="columnheader">内存</div>
          <div role="columnheader">候选更新版本</div>
          <div role="columnheader">状态</div>
        </div>
        <div className="stackServicesBody" role="rowgroup">
          {visibleServices.map((service) => {
            const versionState = resolveCandidateVersionState(service)
            const status = serviceRowStatus(service)
            const policyProjection =
              status === 'blocked' ||
              status === 'archMismatch' ||
              !service.candidate ||
              !hasPolicyAction(service.autoUpdate)
                ? null
                : service.autoUpdate
            const sample = latestByService[service.id] ?? null
            const resourceUnavailable =
              monitorDisabled || missing || !sample || (!archived && (stale || isSampleStale(sample)))
            const cpuValue = resourceUnavailable ? '--' : formatCpu(sample.cpuPercent)
            const memoryValue = resourceUnavailable ? '--' : formatMemory(sample)
            const lifecycle = service.lifecycleState ?? 'unknown'
            const nextRoute = { name: 'service' as const, stackId, serviceId: service.id }
            const rowContent = (
              <>
                <div className="stackServiceCell stackServiceNameCell" role="cell">
                  {missing ? null : (
                    <a
                      className="stackServiceRowLink"
                      href={currentHref(nextRoute)}
                      aria-label={`查看服务 ${service.name}`}
                      onClick={(event) => {
                        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                        event.preventDefault()
                        navigate(nextRoute)
                      }}
                    />
                  )}
                  <span
                    className={`stackServiceLifecycleDot stackServiceLifecycleDot-${lifecycle}`}
                    aria-hidden="true"
                  />
                  <div className="stackServiceNameBlock">
                    <span className="stackServiceName mono">{service.name}</span>
                    <span className="stackServiceLifecycleLabel">{lifecycleLabel(lifecycle)}</span>
                  </div>
                </div>

                <div className="stackServiceCell stackServiceTagCell" data-label="当前镜像 tag" role="cell">
                  {missing ? (
                    <Mono>{versionState.currentDisplayTag}</Mono>
                  ) : (
                    <>
                      <CurrentVersionPopover
                        serviceId={service.id}
                        displayTag={versionState.currentDisplayTag}
                        imageTag={service.image.tag}
                        imageDigest={service.image.digest ?? null}
                        resolvedTag={service.image.resolvedTag}
                        resolvedTags={service.image.resolvedTags}
                        inferenceLoading={versionState.inferencePending}
                      >
                        {versionState.currentDisplayTag}
                      </CurrentVersionPopover>
                      {versionState.showRawTag ? (
                        <span className="stackServiceRawTag mono muted">{service.image.tag}</span>
                      ) : null}
                    </>
                  )}
                </div>

                <div
                  className="stackServiceCell stackServiceMetricCell stackServiceCpuCell"
                  data-label="CPU"
                  data-stack-service-cpu={service.id}
                  role="cell"
                >
                  {cpuValue}
                </div>

                <div
                  className="stackServiceCell stackServiceMetricCell stackServiceMemoryCell"
                  data-label="内存"
                  data-stack-service-memory={service.id}
                  role="cell"
                >
                  {memoryValue}
                </div>

                <div className="stackServiceCell stackServiceCandidateCell" data-label="候选更新版本" role="cell">
                  {versionState.showCandidate ? (
                    <>
                      {missing ? (
                        <Mono>{versionState.candidateDisplayTag}</Mono>
                      ) : (
                        <VersionTagsPopover
                          serviceId={service.id}
                          candidateTag={versionState.candidateTag}
                          candidateDigest={service.candidate?.digest ?? null}
                        >
                          {versionState.candidateDisplayTag}
                        </VersionTagsPopover>
                      )}
                      {versionState.sameDisplayUpdate ? (
                        <span className="versionInlineHint">同标签新 digest</span>
                      ) : null}
                    </>
                  ) : (
                    <span className="muted">--</span>
                  )}
                </div>

                <div className="stackServiceCell stackServiceStatusCell" role="cell">
                  {missing ? (
                    <Pill tone="bad">missing</Pill>
                  ) : (
                    <Pill tone={policyProjection ? policyActionTone(policyProjection.policyStatus) : statusTone(status)}>
                      {policyProjection ? policyActionLabel(policyProjection.policyStatus) : statusLabel(status)}
                    </Pill>
                  )}
                </div>
              </>
            )

            if (missing) {
              return (
                <div className="stackServiceRow stackServiceRowReadonly" key={service.id} role="row">
                  {rowContent}
                </div>
              )
            }

            return (
              <div className="stackServiceRow stackServiceRowLinkable" key={service.id} role="row">
                {rowContent}
              </div>
            )
          })}
        </div>
      </div>
      <div className="stackServicesFoot muted">
        {missing
          ? 'Stack 记录缺失，CPU / 内存暂不可用。'
          : monitorDisabled
            ? '资源监控已关闭，CPU / 内存列显示 --。'
            : archived
              ? '归档 Stack 仅展示最近可用样本（只读）。'
            : stale
              ? '样本已过期，CPU / 内存暂不作为当前值显示。'
              : anyServiceStale
                ? '部分服务样本已过期，CPU / 内存暂不作为当前值显示。'
                : anyServiceNoData
                  ? '部分服务暂无样本，CPU / 内存暂不作为当前值显示。'
                  : 'CPU 与内存为各服务最新样本；其余资源指标请查看监控分区。'}
      </div>
    </div>
  )
}
