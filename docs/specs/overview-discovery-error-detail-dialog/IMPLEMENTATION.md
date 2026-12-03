# Dockrev：概览发现异常详情改为点击弹窗并消除双 tooltip 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-04-05
- Last: 2026-04-05

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 新增共享 `Dialog` primitive，并保持 Storybook primitive 覆盖。
- [x] M2: 概览页 discovery `详情` 交互切换到 dialog，移除 `fullError` hover/title 暴露。
- [x] M3: 补齐复制反馈、长文本样式与移动端 dialog 布局。
- [x] M4: 更新 Storybook 场景、play 断言与视觉证据。
- [x] M5: 完成 lint/build/test-storybook、spec sync 与 merge-ready 收口。

## References

- `./SPEC.md`
