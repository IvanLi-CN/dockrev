# Dockrev：候选版本首屏预取加载态（修复 latest 悬浮后才加载） 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-02-28
- Last: 2026-02-28

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: `VersionTagsPopover` 支持可选挂载预取，并在预取阶段显示 `加载中…`。
- [x] M2: `Services/Overview` 仅对“未解析 floating 候选”传入预取开关。
- [x] M3: Storybook 场景与 `test-storybook` 增加“无交互首屏 loading”回归断言。
- [x] M4: lint/build/storybook 回归全部通过。

## References

- `./SPEC.md`
