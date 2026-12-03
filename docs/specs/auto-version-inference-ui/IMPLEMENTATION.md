# Dockrev：自动推测当前版本号（floating tag 反推 + UI 交互对齐） 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 后端 runtime digest 采集与 `resolvedTag` 推断/持久化、API 字段与 Web 展示/状态对齐、关键单测与前端门槛三项里程碑全部交付，2026-01-31 通过回归验证。
- Legacy source: `docs/plan/zdg25:auto-version-inference-ui/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1（已勾选）：check 采集 runtime digest + 推断 `resolvedTag` + DB 持久化。
- M2（已勾选）：HTTP API 返回 `resolvedTag(s)` 字段，Web UI 展示 `tag ≈ resolvedTag` 并对齐状态/提示逻辑。
- M3（已勾选）：补齐 multi-arch platform digest 选择、runtime digest→semver 推断及降级分支单测。
- 验证（2026-01-31）：`cargo test -p dockrev-api` 与 `web` build 回归通过。
- 当前推断实现的数据源后来由 digest snapshot 统一（见 `docs/specs/version-inference-convergence/SPEC.md`），对外字段与展示口径不变。
- 已知缺口（范围外）：非 semver tag（`stable`/`prod`）不做推断；多 digest 或无法访问 Docker 时按设计降级不推测。

## References

- `./SPEC.md`
- `docs/plan/zdg25:auto-version-inference-ui/PLAN.md`
