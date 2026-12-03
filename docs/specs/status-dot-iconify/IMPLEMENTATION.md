# Dockrev：状态点升级为 Iconify（全站） 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-01
- Last: 2026-03-01

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 接入 `@iconify/react` + `@iconify-icons/mdi` 并定义状态图标映射。
- [x] M2: `StatusRemark` 渲染 Iconify 图标并保留现有文本语义。
- [x] M3: Settings webhook 状态点切换到统一 Iconify 语义。
- [x] M4: 修复 light 主题状态点颜色覆盖，确保状态色不被主题规则吞掉。
- [x] M5: Storybook 场景补齐并完成 lint/typecheck/build 验证。

## References

- `./SPEC.md`
