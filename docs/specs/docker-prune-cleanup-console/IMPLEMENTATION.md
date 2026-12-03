# Dockrev：Docker Prune 清理控制台 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-29
- Last: 2026-07-07

## 实现前置条件（Definition of Ready / Preconditions）

- 范围、预设定义、作用域边界与确认交互已冻结。
- `scan` / `apply` 的 HTTP 契约与 stale fingerprint 处理已定稿。
- Stack orphan / unownedGroup 的归属规则已明确，不依赖实现中临时决定。
- Storybook 与视觉证据要求已纳入本规格。

## 文档更新（Docs to Update）

- `docs/specs/README.md`: 新增本规格索引项并维护状态
- `docs/specs/docker-prune-cleanup-console/contracts/http-apis.md`: 冻结 cleanup scan/apply 契约

## 计划资产（Plan assets）

- Directory: `docs/specs/docker-prune-cleanup-console/assets/`
- In-plan references: `![...](./assets/<file>.png)`
- Visual evidence source: maintain `## Visual Evidence` in this spec when owner-facing or PR-facing screenshots are needed.

## 资产晋升（Asset promotion）

None

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 完成 cleanup scan/apply API、job plumbing、归属分类与 Rust 测试
- [x] M2: 完成 `/cleanup` 页面、导航入口、确认弹窗、stale retry UX 与前端共享类型
- [x] M3: 补齐 Storybook、视觉证据、质量检查、spec sync 与 PR 收敛

## References

- `./SPEC.md`
