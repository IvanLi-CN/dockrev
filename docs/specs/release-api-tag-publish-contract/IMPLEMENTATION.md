# Dockrev：Release Tag 预创建与发布完成态合同 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 作废（被 ADR 0008 的 PR label release identity 合同替代）
- Lifecycle: superseded
- Successor: `docs/adr/0008-pr-label-release-identity.md`
- Implementation: 合同已被后继取代；历史实现事实见下方记录。
- Created: 2026-03-31
- Last: 2026-04-05

## 文档更新（Docs to Update）

- `README.md`
- `docs/specs/README.md`

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 恢复显式 tag 预创建/校验，并移除 release-action 的 `commit/TARGET_SHA` 代建 tag 依赖
- [x] M2: 将 publication ledger 后移到 GitHub Release 之后
- [x] M3: 补 contract check 防回归
- [x] M4: historical backlog reconcile/strict FIFO/workflow-source queue continuation 合同、回归测试与 README/spec 同步完成；main 上实际恢复执行转交 ``release-queue-live-recovery``

## References

- `./SPEC.md`
