import type { ServiceRollbackTargetResponse } from '../api'
import { rollbackVersionLabel, shortDigest } from '../pages/serviceDetailUtils'
import { Mono } from '../ui'

/**
 * The facts a rollback confirmation shows. Kept beside the dialog that uses it
 * so the page hook is not carrying the markup.
 */
export function RollbackConfirmDetails(props: {
  servicePath: string
  target: ServiceRollbackTargetResponse
  backupValue: string | null
}) {
  const target = props.target
  return (
    <>
      <div className="modalLead">将把该服务回滚到上次升级前的版本。</div>
      <div className="modalKvGrid">
        <div className="modalKvLabel">范围</div>
        <div className="modalKvValue">
          <Mono>service</Mono>
        </div>
        <div className="modalKvLabel">目标</div>
        <div className="modalKvValue">
          <Mono>{props.servicePath}</Mono>
        </div>
        <div className="modalKvLabel">当前版本</div>
        <div className="modalKvValue">
          <span>{rollbackVersionLabel(target.currentDisplayTag, target.currentDigest)}</span>
          <span className="muted">{` · ${shortDigest(target.currentDigest)}`}</span>
        </div>
        <div className="modalKvLabel">回滚目标</div>
        <div className="modalKvValue">
          <span>{rollbackVersionLabel(target.targetDisplayTag, target.targetDigest)}</span>
          {target.targetDigest ? (
            <span className="muted">{` · ${shortDigest(target.targetDigest)}`}</span>
          ) : null}
        </div>
        <div className="modalKvLabel">来源任务</div>
        <div className="modalKvValue">
          <Mono>{target.sourceUpdateJobId ?? '-'}</Mono>
        </div>
        {props.backupValue ? (
          <>
            <div className="modalKvLabel">来源备份</div>
            <div className="modalKvValue">
              <span>{props.backupValue}</span>
            </div>
          </>
        ) : null}
        <div className="modalKvLabel">完成时间</div>
        <div className="modalKvValue">
          <Mono>{target.sourceFinishedAt ?? '-'}</Mono>
        </div>
      </div>
      <div className="modalDivider" />
    </>
  )
}
