# Dockrev API：更新任务使用 stale container id 导致误报失败 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Legacy source: `docs/plan/832pb:fix-update-job-stale-container-id/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1 完成：update job 在 `up -d` 后刷新 container id，rollback 分支同样刷新后再执行健康检查与 digest 记录。
- M2 完成：新增/调整单元测试覆盖“up 后 container id 变化”场景，验证 inspect/healthcheck 使用新 id。
- M3 完成：本地与 `codex-testbox` 模拟测试通过；PR checks 通过（PR #65）。
- 验证命令：`cargo test -p dockrev-api`。

## References

- `./SPEC.md`
- `docs/plan/832pb:fix-update-job-stale-container-id/PLAN.md`
