# Dockrev：Release Queue 线上恢复与历史补账执行 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 作废（ADR 0008 禁止历史 backfill 与 queue recovery）
- Lifecycle: superseded
- Successor: `docs/adr/0008-pr-label-release-identity.md`
- Implementation: 合同已被后继取代；历史实现事实见下方记录。
- Created: 2026-04-05
- Last: 2026-04-05

## 文档更新（Docs to Update）

- `docs/specs/README.md`
- `docs/specs/release-queue-live-recovery/SPEC.md`

## 实现里程碑（Milestones / Delivery checklist）

- [ ] M1: 合并 ``release-api-tag-publish-contract`` 并确认 `main` 上的 release workflow 使用新合同运行
- [ ] M2: 历史 published backlog reconcile 结果可见并留痕
- [ ] M3: `0.38.2` / `0.39.0` / `0.39.1` 的恢复发布结果完成记录
- [ ] M4: specs index 与最终结论同步完成

## References

- `./SPEC.md`
