# Dockrev：Release Queue Override 收口硬化 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 作废（被 ADR 0008 的 PR label release identity 合同替代）
- Lifecycle: superseded
- Successor: `docs/adr/0008-pr-label-release-identity.md`
- Implementation: 合同已被后继取代；历史实现事实见下方记录。
- Created: 2026-03-30
- Last: 2026-03-30

## 文档更新（Docs to Update）

- `README.md`: 增补 release-infra PR label policy 与 skip override 恢复方式。
- `docs/specs/README.md`: 新增本 spec 索引，并在完成后记录 fast-track 收口说明。

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 新增 release-infra label gate 规则，并冻结 remediation 文案。
- [x] M2: 引入 `refs/notes/release-overrides` 与 `record-override(skip)`，让 queue 可跳过 frozen mislabel target。
- [x] M3: `Release` workflow 支持 manual skip override，并完成 queue continuation 对接。
- [x] M4: source-PR release comment 子合同移除，publication ledger 继续作为发布事实。
- [ ] M5: 快车道收敛到 latest PR merge-ready，并完成 `PR #187` skip 恢复验证路径。

## References

- `./SPEC.md`
