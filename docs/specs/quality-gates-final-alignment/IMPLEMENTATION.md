# Dockrev：quality-gates 最终版对齐（merge queue + 条件 review + required checks） 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 作废（当前仓库采用 PR-only required-check 合同，merge queue 不在范围内）
- Lifecycle: superseded
- Successor: `.github/workflows/quality-gates-contract.yml`
- Implementation: 合同已被后继取代；历史实现事实见下方记录。
- Created: 2026-03-11
- Last: 2026-06-27

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: `PR Label Gate` 对齐 merge queue fail-closed 入口 PR / 关联 PR 证明。
- [x] M2: `CI (PR)` 补齐 `merge_group`，让 required jobs 在 merge queue 上稳定产出。
- [ ] M3: 条件 review 改回 workflow-backed `Review Policy Gate`，并清除与 GitHub native review ruleset 的语义冲突。
- [ ] M4: 完成 PR 收敛、合并，以及 GitHub required checks / branch protection live 对齐与复核。

## References

- `./SPEC.md`
