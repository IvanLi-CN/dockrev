# Dockrev：版本列推测 pending 统一为加载中 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-01
- Last: 2026-03-01

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: `versionDisplay` pending 文案从 `等待中…` 改为 `加载中…`。
- [x] M2: `CurrentVersionPopover` 在 inference pending 时复用 `versionTagsTriggerLoading` 样式（rawTag 行不受影响）。
- [x] M3: 版本列箭头在 loading 条件下弱化（与两端一致）。
- [x] M4: Storybook + `test-storybook` 增加“加载中… -> 加载中…”页面回归用例。
- [x] M5: Web 侧 test/lint/build/test-storybook 全部通过。

## References

- `./SPEC.md`
