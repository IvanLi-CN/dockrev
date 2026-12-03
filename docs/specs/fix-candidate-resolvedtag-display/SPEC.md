# Dockrev Web：候选版本展示统一优先使用 resolvedTag

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 线上接口已返回候选推断版本（`candidate.resolvedTag`），但 Web 多处仍直接渲染 `candidate.tag`（例如 `latest`），造成“候选版本号推断正确但界面仍显示 latest”的错觉与误导。
- 各页面历史上存在重复的展示实现，只修一处容易再次分叉。

## 目标 / 非目标

### Goals

- 统一候选版本展示策略：优先展示 `candidate.resolvedTag`，缺失时回退 `candidate.tag`。
- 用共享 helper 消除页面间重复实现，保持后端契约不变。

### Non-goals

- 不改后端扫描/推断逻辑。
- 不改 API 字段结构或命名。
- 不改 `VersionTagsPopover` 的查询参数语义（仍基于 raw tag + digest）。

## 范围（Scope）

### In scope

- `web/src/pages/OverviewPage.tsx`
- `web/src/pages/ServicesPage.tsx`
- `web/src/pages/ServiceDetailPage.tsx`
- 新增前端共享 helper（统一 current/candidate 的显示规则）。

### Out of scope

- `crates/**`（Rust API/DB/scan）。
- 任务执行逻辑（update/check/runtime-scan）。

## 需求（Requirements）

### MUST

- 候选版本展示在主展示位必须优先使用 `candidate.resolvedTag`；缺失或非 semver 时回退 raw `candidate.tag`。
- Overview / Services / ServiceDetail 三处必须使用同一共享 helper，不得各自实现。
- `VersionTagsPopover` 必须仍可正常打开并展示 digest/tags 详情。
- 前端不得出现 TypeScript 构建错误。

## 验收标准

- Given `candidate.tag=latest` 且 `candidate.resolvedTag=v0.2.51`，When 渲染 Overview/Services/ServiceDetail，Then 三处均显示 `v0.2.51`。
- Given `candidate.resolvedTag` 缺失或不是 semver，When 渲染列表，Then 回退显示 raw `candidate.tag`。
- Given 打开 `VersionTagsPopover`，Then 仍可展示 digest/tags 详情。
- 前端构建通过，无 TypeScript 错误。

## 验证

- 新增前端单测覆盖候选显示函数：resolved 优先、回退 raw、非法 resolved 回退。
- `bun run build`（web 构建验证）。

## 参考

- `web/src/pages/OverviewPage.tsx`
- `web/src/pages/ServicesPage.tsx`
- `web/src/pages/ServiceDetailPage.tsx`
- `web/src/candidateVersionState.ts`、`web/src/versionDisplay.ts`（共享展示 helper 的现居位置）
- `docs/plan/rsezg:fix-candidate-resolvedtag-display/PLAN.md`（pending delete approval）
