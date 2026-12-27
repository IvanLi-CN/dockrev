import { useState } from 'react'
import {
  ApiError,
  archiveStack,
  deleteMissingStack,
  getStackRecordDeletionPreview,
  restoreStack,
  type AutoUpdatePolicy,
  type StackDetail,
  type StackSettings,
} from '../api'
import type { AsyncDataPhase, AsyncDataTrigger } from '../asyncData'
import { useConfirm } from '../confirm'
import { navigate } from '../routes'
import { publishServiceTreeRefresh } from '../serviceTreeRefresh'
import { Button, Mono, Pill } from '../ui'
import { AsyncDataRegion, AsyncDataSkeleton } from './AsyncDataRegion'
import {
  AutoUpdatePolicyResultCard,
  type AutoUpdateServiceResult,
} from './AutoUpdatePolicyResultCard'

function missingStackReasonCopy(reason?: string): string {
  const normalized = reason?.trim() ?? ''
  if (normalized === 'stack_is_not_missing' || normalized === 'stack is no longer missing') {
    return '该 Stack 已恢复为可发现状态，请刷新后重试。'
  }
  if (normalized === 'stack_has_pending_operation' || normalized === 'stack has a pending operation') {
    return '该 Stack 存在正在运行的任务，请等待任务结束后重试。'
  }
  if (normalized === 'managed_override_recovery_pending') {
    return '该 Stack 仍有待恢复的临时配置，请先完成恢复。'
  }
  if (normalized === 'compose_files_reappeared' || normalized === 'Compose files reappeared') {
    return 'Compose 文件已重新出现，请刷新后确认。'
  }
  if (normalized.startsWith('compose_files_unreadable')) {
    return 'Compose 文件状态暂时无法确认，请检查权限后重试。'
  }
  if (normalized.startsWith('backup_artifact_unsafe') || normalized.startsWith('backup artifacts changed')) {
    return '备份路径或内容已变化，记录未删除，请刷新后重试。'
  }
  if (normalized === 'database deletion preconditions changed') {
    return '删除前提已变化，记录未删除，请刷新后重试。'
  }
  if (normalized === 'stack record deletion already in progress') {
    return '已有删除请求正在处理，请稍后刷新。'
  }
  return '删除前提已变化，记录未删除，请刷新后重试。'
}

function missingStackConflictMessage(error: ApiError): string {
  const details =
    typeof error.details === 'object' && error.details !== null
      ? (error.details as { reason?: unknown })
      : null
  const reason = typeof details?.reason === 'string' ? details.reason : error.message
  return `删除冲突：${missingStackReasonCopy(reason)}`
}

export function StackSettingsSection(props: {
  stack: StackDetail
  policy: AutoUpdatePolicy
  settings: StackSettings | null
  settingsPhase: AsyncDataPhase
  settingsLoadError: string | null
  settingsTrigger: AsyncDataTrigger
  serviceResults: AutoUpdateServiceResult[]
  busy: boolean
  isOnline: boolean
  onOpenPolicySettings: () => void
  onRetrySettings: () => void
  onStackMutated: () => Promise<void> | void
  onError: (message: string) => void
}) {
  const {
    stack,
    policy,
    settings,
    settingsPhase,
    settingsLoadError,
    settingsTrigger,
    serviceResults,
    busy,
    isOnline,
    onOpenPolicySettings,
    onRetrySettings,
    onStackMutated,
    onError,
  } = props
  const confirm = useConfirm()
  const [mutationBusy, setMutationBusy] = useState(false)
  const readOnly = !isOnline
  const actionsDisabled = busy || mutationBusy || readOnly
  const composeFiles = stack.compose.composeFiles ?? []
  const archived = Boolean(stack.archived)
  const missing = Boolean(stack.missing)

  const handleArchiveToggle = () => {
    void (async () => {
      if (actionsDisabled) return
      const nextArchived = !archived
      const ok = await confirm({
        title: nextArchived ? `确认归档 Stack ${stack.name}？` : `确认恢复归档 Stack ${stack.name}？`,
        body: (
          <div className="modalLead">
            {nextArchived
              ? '归档后该 Stack 不参与自动更新，服务与监控只读展示；可随时恢复归档。'
              : '恢复后该 Stack 重新参与发现与自动更新策略。'}
          </div>
        ),
        confirmText: nextArchived ? '归档' : '恢复归档',
        cancelText: '取消',
        confirmVariant: nextArchived ? 'danger' : 'primary',
        badgeText: nextArchived ? '归档' : null,
      })
      if (!ok) return
      setMutationBusy(true)
      try {
        if (nextArchived) await archiveStack(stack.id)
        else await restoreStack(stack.id)
        publishServiceTreeRefresh({ stackId: stack.id, reason: nextArchived ? 'stack-archived' : 'stack-restored' })
        await onStackMutated()
      } catch (error: unknown) {
        onError(error instanceof Error ? error.message : String(error))
      } finally {
        setMutationBusy(false)
      }
    })()
  }

  const handleDeleteMissing = () => {
    void (async () => {
      if (actionsDisabled) return
      setMutationBusy(true)
      try {
        const preview = await getStackRecordDeletionPreview(stack.id)
        if (!preview.canDelete) {
          throw new Error(`当前不可删除：${missingStackReasonCopy(preview.blockingReason)}`)
        }
        const approved = await confirm({
          title: `永久删除缺失记录：${stack.name}`,
          body: (
            <div>
              <p>将删除 Dockrev 中的 Stack、服务、历史元数据和备份文件。</p>
              <p>不会停止、删除或修改宿主机 Compose 文件、容器、镜像、卷、网络或构建缓存。</p>
              <p>如果仍有 Docker 资源，它们会保留，但删除记录后 Dockrev 不再把它们视为该 Stack 的已知归属，后续可能按未归属资源规则处理。</p>
              <p>删除后若 Compose 文件重新出现，Discovery 会创建新的 Stack 记录。</p>
            </div>
          ),
          confirmText: '永久删除记录',
          confirmVariant: 'danger',
          badgeText: '不可撤销',
          badgeTone: 'bad',
        })
        if (!approved) return
        await deleteMissingStack(stack.id)
        publishServiceTreeRefresh({ stackId: stack.id, reason: 'stack-record-deleted' })
        navigate({ name: 'services' })
      } catch (error: unknown) {
        const message =
          error instanceof ApiError && error.status === 409
            ? missingStackConflictMessage(error)
            : error instanceof Error
              ? error.message
              : String(error)
        await Promise.resolve()
          .then(() => onStackMutated())
          .catch(() => undefined)
        onError(message)
      } finally {
        setMutationBusy(false)
      }
    })()
  }

  return (
    <div className="stackSettingsSection" data-stack-detail-section="settings">
      {archived ? (
        <div className="stackSettingsArchiveNotice" role="status">
          <Pill tone="warn">archived</Pill>
          <span>归档期间不参与自动更新，恢复后生效。</span>
        </div>
      ) : null}
      {missing ? (
        <div className="stackSettingsArchiveNotice" role="status">
          <Pill tone="bad">missing</Pill>
          <span>Stack 记录缺失：监控无数据，服务列表只读；可恢复 Compose 文件或永久删除记录。</span>
        </div>
      ) : null}

      <AsyncDataRegion
        className="stackDetailPolicyRegion"
        error={settingsLoadError}
        hasData={settings !== null}
        label="正在刷新自动更新策略"
        onRetry={onRetrySettings}
        phase={settingsPhase}
        skeleton={<AsyncDataSkeleton lines={3} />}
        trigger={settingsTrigger}
      >
        <AutoUpdatePolicyResultCard
          busy={busy || mutationBusy || readOnly}
          onOpenSettings={onOpenPolicySettings}
          policy={policy}
          scope="stack"
          serviceResults={serviceResults}
        />
      </AsyncDataRegion>

      <div className="card stackSettingsInfoCard" data-stack-settings-card="info">
        <div className="title">Stack 信息</div>
        <div className="stackSettingsInfoGrid">
          <div className="stackSettingsInfoItem">
            <div className="label">Stack ID</div>
            <div className="stackSettingsInfoValue">
              <Mono>{stack.id}</Mono>
            </div>
          </div>
          <div className="stackSettingsInfoItem">
            <div className="label">Compose 类型</div>
            <div className="stackSettingsInfoValue">
              <Mono>{stack.compose.type}</Mono>
            </div>
          </div>
          <div className="stackSettingsInfoItem">
            <div className="label">Compose 文件</div>
            <div className="stackSettingsInfoValue stackSettingsFileList">
              {composeFiles.length ? (
                composeFiles.map((file) => (
                  <Mono key={file}>{file}</Mono>
                ))
              ) : (
                <span className="muted">--</span>
              )}
            </div>
          </div>
          <div className="stackSettingsInfoItem">
            <div className="label">Env 文件</div>
            <div className="stackSettingsInfoValue">
              {stack.compose.envFile ? <Mono>{stack.compose.envFile}</Mono> : <span className="muted">--</span>}
            </div>
          </div>
        </div>
      </div>

      <div className="card stackSettingsActionsCard" data-stack-settings-card="actions">
        <div className="stackSettingsActionsHead">
          <div>
            <div className="title">Stack 操作</div>
            <div className="muted">
              归档、恢复归档与缺失记录清理；Stack 启动 / 停止 / 重启仍在页面顶部操作。
            </div>
          </div>
        </div>
        <div className="stackSettingsActions">
          <Button
            disabled={actionsDisabled}
            onClick={handleArchiveToggle}
            variant={archived ? 'primary' : 'ghost'}
          >
            {archived ? '恢复归档' : '归档 Stack'}
          </Button>
          {missing ? (
            <Button
              disabled={actionsDisabled}
              onClick={handleDeleteMissing}
              variant="ghost"
            >
              永久删除缺失记录
            </Button>
          ) : null}
        </div>
        {readOnly ? (
          <div className="muted stackSettingsReadonlyNote">当前离线，归档、恢复与删除操作需要联网。</div>
        ) : null}
      </div>
    </div>
  )
}
