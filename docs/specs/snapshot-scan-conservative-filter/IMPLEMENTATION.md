# Dockrev：版本推测扫描提速（保守过滤） 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-04
- Last: 2026-03-04

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: `service_check.rs` 新增保守过滤常量并重写 considered 选择算法。
- [x] M2: 新增 `service_check.rs` 单测覆盖 anchors/cap/fallback 三类场景。
- [x] M3: 更新 `api/tests.rs` 里 anchor outside depth 场景的 considered 断言。
- [x] M4: 完成后端测试回归并记录结果。

## References

- `./SPEC.md`
