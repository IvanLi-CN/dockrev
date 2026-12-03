# Dockrev：发布流程补齐 Channel 显式选择（PR + Label） 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- `docs/plan/mzqkx:prerelease-channel/PLAN.md`（pending delete approval）是本主题的起源计划；其 channel 显式选择契约已被 `docs/specs/release-channel-promotion/SPEC.md` 取代（successor）。

## Change Log

- 2026-03-04: 创建规格并完成实现：发布 channel 改为显式必选（`stable|rc`），CI gate / release-intent / release workflow / README 同步更新，远端 labels 完成迁移。
- 2026-03-04: 增加 `release-channel-contract-check.sh` 并接入 `CI (PR)` / `CI (main)` 的 Lint & Checks，覆盖 stable/rc/缺失/冲突/未知通道矩阵与 release.yml 关键分支不变量。
- 2026-03-04: 强化门禁可信性与稳定性：`label-gate.yml` 改为 `pull_request_target` 并固定检出 `base.sha` 执行 gate 脚本；contract-check 增加 trusted-workflow 不变量与 mock API 启动重试。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
