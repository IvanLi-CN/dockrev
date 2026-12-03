# Dockrev：GHCR Webhook 收件箱 SSE 实时更新 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-09
- Last: 2026-03-09

## 实现前置条件（Definition of Ready / Preconditions）

- 目标/非目标与边界已锁定。
- 现有收件箱列表 API 保持兼容，不改分页/搜索契约。
- 新 SSE 与事件表命名已冻结，可直接实现与测试。

## 文档更新（Docs to Update）

- `docs-site/docs/api-reference.md`: 补 deliveries SSE 路由、事件名、cursor 语义与鉴权说明
- `docs/specs/README.md`: 新增 spec 索引并随实现进度更新状态

## 计划资产（Plan assets）

- Directory: `docs/specs/ghcr-webhook-inbox-sse/assets/`
- In-plan references: `![...](./assets/<file>.png)`
- PR visual evidence source: maintain `## Visual Evidence (PR)` in this spec when PR screenshots are needed.
- If an asset must be used in impl (runtime/test/official docs), list it in `资产晋升（Asset promotion）` and promote it to a stable project path during implementation.

## 资产晋升（Asset promotion）

None

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 后端新增 delivery 事件日志表、DB helper 与 SSE 路由
- [x] M2: webhook 路径在新建 / duplicate attempt / outcome update 三种场景发出 delivery 事件
- [x] M3: 收件箱页面接入 SSE 并保持分页/筛选/搜索状态稳定
- [x] M4: API 文档与自动化测试覆盖新 SSE 契约

## References

- `./SPEC.md`
