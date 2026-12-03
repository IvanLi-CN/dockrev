# Dockrev：Popover 局部刷新边界收敛 + Snapshot 并发调整 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-10
- Last: 2026-03-10
- Notes: fast-track

## 文档更新（Docs to Update）

- `docs/specs/README.md`：新增索引并在完成后同步状态。
- `docs-site/docs/api-reference.md`
- `docs-site/docs/zh/api-reference.md`
- `docs-site/docs/en/api-reference.md`

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 新增 digest 级 refresh 请求/响应契约，并让 refresh API 只处理单一 digest。
- [x] M2: `digest-tags-snapshot` 在目标 digest 有 in-flight task 时返回 `pending`，支撑 popover 本地刷新闭环。
- [x] M3: 前端 current/candidate popover 改为局部刷新，不再派发全局 refresh 事件。
- [x] M4: 并发常量调整为 `2 / 4 / 7`，并同步 worker / registry 相关测试。
- [x] M5: docs-site API reference、Storybook 回归与交互验证同步完成。

## References

- `./SPEC.md`
