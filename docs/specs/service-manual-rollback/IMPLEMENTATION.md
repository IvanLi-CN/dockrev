# Dockrev：服务详情页手动回滚到升级前版本 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-04-05
- Last: 2026-04-12

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 新增 rollback target 解析与服务级手动 rollback API。
- [x] M2: 新增 rollback job 真实生产路径、冲突保护与后端回归测试。
- [x] M3: 服务详情页接入回滚按钮、确认对话框、禁用提示与任务直达行为。
- [x] M4: 补齐 Storybook mock/stories、视觉证据与 spec 落盘。
- [x] M5: 快车道推进到 latest PR `merge-ready`。

## References

- `./SPEC.md`
