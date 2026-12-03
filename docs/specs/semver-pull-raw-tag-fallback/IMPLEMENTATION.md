# Dockrev：非 service update 的 semver pull 保留 OCI 原始 tag 并回退无 v 变体 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 重新设计（`explicit-update-tag-contract`）
- Lifecycle: superseded
- Successor: `docs/specs/explicit-update-tag-contract/SPEC.md`
- Implementation: 合同已被后继取代；历史实现事实见下方记录。
- Created: 2026-03-10
- Last: 2026-03-10

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: `updater.rs` 生成 ordered semver candidates，并在 `semver_pull` 中按顺序尝试 raw/normalized tag。
- [x] M2: 补齐 raw success、fallback success、already-tagged short-circuit、dual failure 聚合错误与 service-scope guard 的回归测试。
- [x] M3: 完成验证与规格同步，更新索引状态。

## References

- `./SPEC.md`
