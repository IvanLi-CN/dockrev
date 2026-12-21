# Dockrev：Stack 详情页三分区（服务 / 监控 / 设置） 实现状态

> 当前有效规范仍以 `./SPEC.md` 为准；这里记录实现覆盖、交付进度与 rollout 相关事实，避免这些细节散落到 PR / Git 历史里。

## Current Status

- Implementation: 未开始
- Lifecycle: active
- Catalog note: None

## Implementation Coverage

- Requirement coverage: 尚未实现。规划范围包括 `web/src/routes.ts`、`web/src/pages/StackDetailPage.tsx`、Stack 监控面板、Stack 服务列表、Stack 设置分区与只读快照；后端包括 Stack 级资源历史与单条 Stack SSE。
- Verification commands: 实现后按仓库既有门禁补充前端测试、`bun run --cwd web build`、Storybook build 与后端 `cargo test --workspace`。
- Rollout facts: 无数据库 schema 迁移；Stack 级资源接口复用现有 `service_resource_samples`、`service_resource_rollups` 与采样 Hub。只读快照 payload 版本升级到 `3`。

## Coverage / rollout summary

- 当前尚未记录额外 rollout 事实。

## Remaining Gaps

- 全部需求尚未实现：三分区路由与共享页头、Stack 资源历史与单条 SSE、监控摘要与按 Service 堆叠图（含双向负半轴）、服务列表、设置分区、归档与缺失 Stack 行为、离线只读快照、移动端适配、Storybook 场景与 owner-facing 视觉证据。

## Related Changes

- None

## References

- `./SPEC.md`
- `./HISTORY.md`
