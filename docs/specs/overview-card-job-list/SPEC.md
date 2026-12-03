# Dockrev：概览卡片任务列表增强（运行中/排队展示 + 补齐 + 直达详情）

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 概览页“运行态与结果”卡片当前只展示统计与最近一条任务，无法快速查看当前排队与进行中的任务清单。
- 一线运维需要在概览页直接判断当前执行压力，并快速跳转到具体任务详情定位问题。
- 现有 `/queue` 页能力完整，但在概览路径下多一步跳转，影响扫描效率。

## 目标 / 非目标

### Goals

- 在概览页“运行态与结果”卡片新增可点击任务列表。
- 列表项采用单行紧凑列表（非卡片样式），避免占用过高垂直空间。
- 列表规则改为按“未终止/终止”动态展示：`n=0` 时最多 5 条终止；`1<=n<=5` 时补齐到 5；`n>5` 时最多 10 条未终止。
- 终止状态定义与后端保持一致：`success/failed/rolled_back`；其余状态均视为未终止。
- 概览任务列表通过 Jobs SSE 订阅实时刷新，避免状态变更依赖手动刷新。
- 点击任意任务条目可直接跳转到任务详情页（`/queue/<jobId>`）。

### Non-goals

- 不修改后端 API、数据库查询和任务执行语义。
- 不调整队列页 `/queue` 的筛选交互与页面布局。
- 不修改任务详情页字段结构。

## 范围（Scope）

### In scope

- `web/src/pages/overviewJobsCard.ts`（新增：概览卡片任务选择器）
- `web/src/pages/OverviewPage.tsx`
- `web/src/App.css`
- `web/tests/overviewJobsCard.test.ts`（新增）
- `web/src/stories/mocks/dockrevMockApi.ts`
- `web/src/stories/pages/OverviewPage.stories.tsx`
- `docs/specs/README.md`

### Out of scope

- `crates/**` 后端代码。
- 任务状态定义、SSE 推送协议、任务详情字段。

## 接口契约（Interfaces & Contracts）

- Backend API: None（继续使用 `GET /api/jobs`）。
- Route: None（继续使用 `navigate({ name: 'job', jobId })`）。
- Frontend helper（新增）：
  - `selectOverviewJobsForCard(jobs, { maxItems })`
  - `toOverviewJobCardItem(job)`

## 验收标准（Acceptance Criteria）

- Given jobs 中未终止任务数量为 0，When 打开概览页，Then 卡片最多显示 5 条终止状态任务。
- Given jobs 中未终止任务数量 `1<=n<=5`，When 打开概览页，Then 先显示全部未终止任务，再补齐终止状态到 5 条。
- Given jobs 中未终止任务数量 `n>5`，When 打开概览页，Then 仅显示最新 10 条未终止任务（不再补终止状态）。
- Given jobs 中未终止任务数量 `1<=n<=5` 且终止任务不足 `5-n`，When 打开概览页，Then 显示全部可用任务且不卡死。
- Given 同 `createdAt` 的任务，When 渲染卡片列表，Then 使用 `id` 倒序作为稳定次级排序。
- Given `/api/jobs/events` 推送任务事件，When 概览页已打开，Then 任务列表与计数在短延迟内自动更新，无需手动点击刷新。
- Given 点击卡片中的任务项，When 触发跳转，Then 进入 `/queue/<jobId>` 并可查看任务详情。
- Given 任务列表渲染，When 查看任一条目，Then 条目以单行显示并在内容过长时省略。
- 空态显示“暂无任务”。
- `bun test --cwd web`、`bun run --cwd web lint`、`bun run --cwd web build`、`DOCKREV_TEST_STORYBOOK_PORT=50999 bun run --cwd web test-storybook` 通过。
