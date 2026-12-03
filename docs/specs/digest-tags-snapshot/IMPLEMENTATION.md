# Dockrev：digest-tags snapshot 持久化（不再 live scan） 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 2026-02-18 完成并创建 PR #71：扫描时持久化并 prune digest-tags 快照，新增 snapshot API，Web popovers 改为只读快照，`cargo test` 与 web `lint`/`build` 通过。
- Legacy source: `docs/plan/fknrb:digest-tags-snapshot/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1（已勾选）：扫描时生成并 upsert digest-tags 快照；按 service prune，仅保留 current/candidate digest。
- M2（已勾选）：新增 snapshot API；Web popovers 改为只读快照并展示 `checkedAt` / considered summary。
- M3（已勾选）：API tests 与 web mocks 补齐；最小验证 `cargo test` + web `lint`/`build` 通过。
- 交付物：PR #71。
- 现状：`crates/dockrev-api/src/api/mod.rs` 同时保留 `/api/services/{service_id}/digest-tags`（调试用途）与 `/api/services/{service_id}/digest-tags-snapshot`（UI 数据源）；Web API 封装同时提供两端点，UI 使用 snapshot。
- 后续关联：`docs/specs/version-inference-convergence/SPEC.md` 让 resolvedTag 推断也以该快照表为单数据源，本规范“UI 只读快照”的合同保持有效。
- 已知缺口：tags 很多且 registry 较慢时，扫描会增加 check/runtime-scan 耗时，依靠深度限制（X=100）+ 并发/预算约束。

## References

- `./SPEC.md`
- `docs/plan/fknrb:digest-tags-snapshot/PLAN.md`
