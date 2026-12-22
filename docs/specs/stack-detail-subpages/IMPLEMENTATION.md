# Dockrev：Stack 详情页三分区（服务 / 监控 / 设置） 实现状态

> 当前有效规范仍以 `./SPEC.md` 为准；这里记录实现覆盖、交付进度与 rollout 相关事实，避免这些细节散落到 PR / Git 历史里。

## Current Status

- Implementation: 已实现；除移动端监控图表待 owner 确认外，其余视觉证据已确认。
- Lifecycle: active
- Catalog note: None

## Implementation Coverage

- Requirement coverage: 已实现三分区 route-backed 信息架构（`服务` / `监控` / `设置`）、共享紧凑 hero 与 topbar 动作、Stack 级资源历史与单条 SSE、按 Service 堆叠图（含网络/磁盘双向负半轴）、服务列表、设置分区、归档与缺失 Stack 行为、离线只读快照 v3 与移动端适配。
- 前端：`web/src/routes.ts`、`web/src/pages/StackDetailPage.tsx`、`web/src/pages/useStackDetailResourceMonitor.ts`、`web/src/components/StackResourcePanel.tsx`、`web/src/components/StackResourceStackedChart.tsx`、`web/src/components/StackServicesSection.tsx`、`web/src/components/StackSettingsSection.tsx`。
- 后端：`crates/dockrev-api/src/resource_usage.rs`、`crates/dockrev-api/src/api/stack_resource_usage.rs`、Stack history/events 路由与测试。
- Storybook：`web/src/stories/pages/StackDetailPage.stories.tsx` 覆盖桌面/移动端三分区、路由切换与 back/forward、监控指标与双向负半轴、缺口/空态/禁用/stale（含逐服务 stale）、离线只读快照、归档/缺失 Stack（含缺失 Stack 服务只读列表）、生命周期菜单与确认、可见性 SSE 生命周期、服务行导航、策略保存刷新。
- Verification commands: `bun test`（359 passed）、`bun run lint`（0 errors，3 条既有 warning）、`bun --bun ./node_modules/.bin/tsc -b`、`bun run build-storybook`、Stack Storybook 41 个 play 故事检查（含 320/393/960/1200px 响应式断言）、`cargo test -p dockrev-api stack_resource_usage`（9 passed）。
- Responsive/theme coverage: Storybook 覆盖 320px / 393px / 960px / 1200px 视口与浅色/深色主题入口；reduced-motion 复用共享 CSS 规则与 `web/tests/theme.test.ts` 检查。
- Rollout facts: 无数据库 schema 迁移；Stack 级资源接口复用现有 `service_resource_samples`、`service_resource_rollups` 与采样 Hub。只读快照 payload 版本升级到 `3`。

## Coverage / rollout summary

- Stack 资源历史与 SSE 复用现有采样协调器；前端在 `服务` 与 `监控` 分区共用唯一连接，切到 `设置`、页面隐藏、离线、归档或监控关闭时关闭连接。
- 监控关闭时 history/events 返回 `409`，前端不建立 SSE；`服务` 分区资源列显示 `--`。
- 视觉证据已产出并写入 `SPEC.md` 的 `Visual Evidence` 小节；桌面三项与移动端摘要已确认，移动端监控图表待 owner 确认。

## Remaining Gaps

- 功能需求无已知缺口。

## Related Changes

- `web/src/stories/pages/StackDetailPage.stories.tsx` 与 `docs/specs/stack-detail-subpages/assets/` 视觉证据资产。

## References

- `./SPEC.md`
- `./HISTORY.md`
