# Dockrev Web：Queue 日志迁移到任务详情页

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- `/queue` 页面用于查看任务列表与执行结果。
- 当日志与任务列表放在同一页（宽屏双栏）时，日志中的长 URL / digest 等 token 会撑大右侧最小内容宽度，导致外层 grid 重新分配宽度、左侧任务列表被挤窄。
- 反馈认为仅靠“让双栏更稳”的 CSS 修补不合理；日志应作为“任务详情”的一部分，在独立页面展示。

## 目标 / 非目标

### Goals

- Queue 列表页（`/queue`）仅展示任务列表与状态信息，不渲染日志。
- 新增任务详情页（Job detail）展示 job 元信息 + 日志：
  - 支持通过 URL 直达（deep link）。
  - 长 URL/digest 等内容可断行或在容器内滚动，但不造成页面整体横向溢出。
- Storybook 中可复现并验证：从列表进入详情页后长日志展示正常，且列表页布局不再受日志长度影响。

### Non-goals

- 不调整后端日志内容、格式或接口。
- 不引入复杂的日志高亮/解析/筛选功能。
- 不做 Jobs 的分页/虚拟列表/增量加载等性能优化（除非后续另立计划）。

## 范围（Scope）

### In scope

- 路由：新增任务详情路由 `/queue/<jobId>`，`Route` 增加 `job` 类型（或等价路由名），sidebar 仍高亮“更新队列”。
- 页面：Queue 列表页点击任务进入任务详情页；详情页展示 job 元信息 + 日志列表（复用现有 `.logs/.logLine` 样式）。
- 样式：约束日志行 CSS grid，确保长 token 不撑破容器（例如 `.logLine` 使用 `minmax(0, 1fr)`，`.logMsg` 允许断行）。
- Storybook：提供包含“长 URL/digest 日志”的 mock scenario；推荐用 `Pages/InteractiveApp` 流程型 story 验证真实导航。
- 自动化回归：更新 `test-storybook`，验证从 `/queue` 点击进入详情页后长日志可见且无脚本错误。

### Out of scope

- 后端 jobs API 变更（字段/接口/排序等）。
- 复杂的日志聚合、筛选、下载等。
- 响应式布局策略调整（移动端本来会单列）。

## 需求（Requirements）

### MUST

- Queue 列表页不渲染日志；点击任务进入任务详情页。
- 任务详情页展示完整日志；长 URL/digest 等内容必须可读（允许断行或容器内滚动），且不造成页面整体横向溢出。
- Storybook 必须能稳定复现并验证该流程。

### SHOULD

- 任务详情页提供“返回列表”入口。
- 任务详情页支持刷新（复用现有 `getJob` / `listJobs` 刷新逻辑）。

## 行为规格

- 路由：`/queue/<jobId>` 解析为 `job` 路由并渲染任务详情页；直接访问该 URL 可加载对应 job。
- 列表页：任务条目可点击，导航到任务详情页；列表页不渲染日志内容。
- 详情页：展示 job 元信息与日志；日志行使用等宽字体与容器内水平滚动，长 token 可读/可复制，页面整体无横向溢出。
- 刷新：详情页复用 `getJob` / `listJobs` 逻辑刷新当前 job 与列表数据。

## 验收标准

- Given 打开 Storybook 的流程型 story（例如 `Pages/InteractiveApp/QueueLongLogs`）
  When 点击任务列表中的 job-long（包含长 URL/digest 日志）
  Then 进入任务详情页并展示日志；长 token 不导致页面整体横向溢出。
- Given 打开 `https://dockrev.ivanli.cc/queue`
  When 点击任意任务进入详情页
  Then 日志在任务详情页展示；列表页布局不再受日志长度影响。

## 验证

- `test-storybook` 覆盖“从 `/queue` 点击进入详情页后长日志可见且无脚本错误”的回归。
- Storybook flow story：`Pages/InteractiveApp/QueueLongLogs`（mock scenario `queue-long-logs`）。

## 参考

- `web/src/routes.ts`
- `web/src/routeContract.ts`
- `web/src/pages/QueuePage.tsx`
- `web/src/pages/JobDetailPage.tsx`
- `web/src/App.css`
- `web/src/mock/dockrevMockApi/fixturesQueueLongLogs.ts`
- `web/src/stories/pages/InteractiveApp.stories.tsx`
- `web/src/stories/pages/JobDetailPage.stories.tsx`
- `docs/plan/bgwkw:fix-queue-logs-layout-shift/PLAN.md`（pending delete approval）
