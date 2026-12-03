# Dockrev 概览页 Stack services 计数修复

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

Dockrev Web 概览页（`/`）按 stack 成组展示“更新候选”，每个组头 summary 含一段 “`N services`”。原实现中 `N` 取的是“本 stack 下具备更新候选（candidate）的 services 数量”，而非该 stack 的总 services 数量：当某 stack 没有任何 candidate 时会显示 `0 services`，与用户对 “services = 总服务数（与 `GET /api/stacks[].services` 一致）” 的认知冲突。

## 目标 / 非目标

### Goals

- 概览页每个 stack 组头展示的 services 数量与 `GET /api/stacks` 返回的 `StackListItem.services` 数值与语义一致。
- 展示逻辑不依赖“同名字段（`services`）在不同 endpoint 中类型不同”的隐式假设：`GET /api/stacks[].services` 为 number，`GET /api/stacks/{id}.services` 为 array。

### Non-goals

- 不改动后端 API 行为与字段命名（不在本计划内将 `services` 重命名为 `serviceCount`）。
- 不做概览页 UI 大改版，仅修复 services 计数的语义与展示。

## 范围（Scope）

### In scope

- `web/src/pages/OverviewPage.tsx` 中 stack 组头 summary 的 services 计数口径与文案。
- 冻结并记录 list/detail 两个 endpoint 的 `services` 数据形状。
- Storybook 侧回归校验（使用仓库既有 test-runner，不引入新测试框架）。

### Out of scope

- 后端 API 行为、DB schema 与字段命名调整。
- 概览页 N+1 请求策略（list + per-stack detail）的改造。

## 需求（Requirements）

### MUST

- 组头 summary 中的 “`N services`” 使用 `StackListItem.services`（`GET /api/stacks`）渲染。
- 在 `updates=0` 且 stack 仍有 services 时，仍展示正确的 services 数量，不再出现 “0 services”。
- 增加自动化回归校验，覆盖“stack 有 services 但无 candidate”的场景，确保不会把 candidate 数量误当 services 总数。
- 冻结并记录相关 HTTP API 数据形状，尤其是 `services` 在 list/detail 两个 endpoint 中的类型差异，避免前端误用导致回归。
- 前端对 `GET /api/stacks` 的消费不得对 `StackListItem.services`（number）取 `.length` 或等价数组用法。

## 行为规格

### 数据形状契约

| 接口 | 字段 | 类型 | 语义 |
| --- | --- | --- | --- |
| `GET /api/stacks` | `services` | number | 该 stack 下 services 总数（包含 archived）；`archivedServices` 为 archived 子集 |
| `GET /api/stacks/{stack_id}` | `services` | `Service[]` | 该 stack 的 service 明细列表 |

### 展示口径

- 组头 “services 总数” 取 `GET /api/stacks` 的聚合字段（`StackListItem.services`）。
- 更新候选/状态分布继续使用 detail 数据（`GET /api/stacks/{id}`）计算，但文案与命名不得与 services 总数混淆。

## 验收标准

- Given 存在至少一个 stack 且其 services 总数 > 0，When 打开概览页（`/`），Then 该 stack 组头 “`N services`” 与 `GET /api/stacks` 对应 stack 的 `services` 字段一致。
- Given 某 stack 的 `updates=0` 且 `services>0`，When 打开概览页，Then 组头不应显示 “0 services”。
- Given 打开服务页（`/services`），When 服务列表加载完成，Then 仍能正常展示与检索服务列表（不受本计划影响）。
- Given 前端代码审查，When 检查概览页对 `GET /api/stacks` 的消费，Then 不存在对 `StackListItem.services` 取 `.length` 或等价的错误用法。

## 验证

- Storybook test-runner：新增/更新针对 OverviewPage 的自动化校验，覆盖 “services>0 且无 candidate” 场景。
- `web`: `npm run build`（`tsc -b` + `vite build`）。
- `web`: `npm run lint`。
- `web`: `npm run test-storybook`。

## 参考

- `web/src/pages/OverviewPage.tsx`
- `web/src/api.ts`
- `web/src/stories/pages/OverviewPage.stories.tsx`
- `crates/dockrev-api/src/api/types/core.rs`
- `docs/plan/0009:fix-overview-services-count/contracts/README.md`
- `docs/plan/0009:fix-overview-services-count/contracts/http-apis.md`
- `docs/plan/0009:fix-overview-services-count/PLAN.md`（pending delete approval）
