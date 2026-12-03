# Dockrev：移除侧栏 Compose 区块并迁移到服务详情页 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-02-27
- Last: 2026-02-27

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 侧栏下线 Compose 区块，保留最近一次扫描。
- [x] M2: 服务详情页新增 Compose 信息展示（含空值回退）。
- [x] M3: 清理 props/state 透传链与 Storybook 调用签名。
- [x] M4: 完成前端验证与回归。

## References

- `./SPEC.md`
