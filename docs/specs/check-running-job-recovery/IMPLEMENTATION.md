# Dockrev API/Web：修复 check jobs 并发与退出未收尾 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Legacy source: `docs/plan/wtb4a:check-running-job-recovery/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- 后端：启动恢复扫描 DB 非终态 jobs，标记 `failed`、写 `finishedAt`，并在 log 与 summary 中记录 terminated: server_restart。
- 后端：SIGTERM/SIGINT 退出时 best-effort 终止非终态 jobs，失败不阻塞退出。
- 后端：`POST /api/checks` 对同 scope 非 stale running job 返回 `409 Conflict` + `existingJobId`；stale job 先终态化再建新 job。
- 前端：概览页/服务页触发扫描时处理 `409`，提示“已有扫描任务运行中”并给出 `/queue/<jobId>` 入口。
- 验证：`cargo test -p dockrev-api`（覆盖 409、stale 自愈、启动恢复落终态）与 `bun -C web run build` 已通过；PR #66 CI 通过（2026-02-15）。

## References

- `./SPEC.md`
- `docs/plan/wtb4a:check-running-job-recovery/PLAN.md`
