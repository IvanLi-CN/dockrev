# Dockrev：仅同 tag 的新 digest 更新（digest-only candidate） 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 2026-02-20 以 PR #74 交付同 tag digest-only 口径：移除 `/candidates`、更新请求锁定扫描 digest（409）、Web 去掉版本选择，并在 `codex-testbox` 完成隔离集成验证。
- Legacy source: `docs/plan/vah6t:same-tag-digest-only-updates/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- 后端（已完成）：扫描改为同 tag digest-only candidate；更新接口加 409 digest 锁定；移除 `/candidates` endpoint；补齐/更新单测。
- 前端（已完成）：移除 `UpdateTargetSelect` 与 `/candidates` 调用；去掉跨标签展示；更新请求必带 `targetDigest`；冲突错误提示。
- 集成验证（已完成）：在 `codex-testbox` 上按 `shared-testbox-runner` 的 RUN_ID/COMPOSE_PROJECT 规范完成 Docker/Compose 验证并记录 Test Plan：fixture `valkey/valkey:8-alpine` 扫描后不产生跨 tag candidate，错误 `targetDigest` 返回 409，正确 digest 返回 200 jobId；清理仅限本次 run 资源，禁止全局 prune。
- 本地验证：`cargo test -p dockrev-api` 与 `cd web && bun run build`。
- 交付物：PR #74。
- 当前代码与规范一致：`/api/services/{service_id}/candidates` 路由不存在，`crates/dockrev-api/src/api/operations/transitions/request.rs` 强制 `scope=service` 提供 `targetDigest` 并做 digest 校验。
- 已知缺口（范围外）：不支持跨 tag 更新；runtime digest 缺失或 registry 查不到当前 tag manifest 时不产生 candidate。

## References

- `./SPEC.md`
- `docs/plan/vah6t:same-tag-digest-only-updates/PLAN.md`
