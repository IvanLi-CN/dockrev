# Dockrev：版本发现时间线联动 GitHub Releases 抽屉 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成（5/5）
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-04-07
- Last: 2026-08-21

## 里程碑（Milestones / checklist）

- [x] M1: 冻结 spec、URL query 契约、后端接口字段与 locate 50 条窗口口径。
- [x] M2: 后端 GitHub client 与 service-scoped releases/list/locate API 落地，并补齐 Rust 测试。
- [x] M3: 前端 App 级 GitHub Releases 抽屉、URL 状态同步与时间线入口联动完成。
- [x] M4: Storybook mock / stories / interaction coverage 完成，并补齐 owner-facing 视觉证据。
- [x] M5: 全量回归 + review-loop 收敛到 merge-ready PR。

## References

- `./SPEC.md`
