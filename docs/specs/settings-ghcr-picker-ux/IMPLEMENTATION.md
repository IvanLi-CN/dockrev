# Dockrev：GHCR 仓库选择器可用性增强（排序 / 搜索 / 筛选 / 拖动批量切换） 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-02-27
- Last: 2026-02-27

## 里程碑（Milestones / checklist）

- [x] M1: 扩展 resolve 响应元数据（visibility/lastActivityAt）并补齐后端测试。
- [x] M2: 实现弹窗搜索/筛选/排序与默认活动排序逻辑。
- [x] M3: 实现开关列拖动批量切换（双向刷选，鼠标/触屏）。
- [x] M4: 更新 Storybook 场景并完成 lint/build/关键路径验证。

## References

- `./SPEC.md`
