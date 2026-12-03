# Dockrev：pending 时候选版本可见性修复

> 本主题合同已被 `Successor` 指定的后继文档取代；本文保留历史契约，实现事实见 `./IMPLEMENTATION.md`，演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 本规格最初用于修复：`versionInference.status=pending` 时候选版本在列表中不可见的问题。
- 该问题的最终产品决策与实现已被 **`inference-pending-loading`** 覆盖（pending 统一为 `加载中…` + 弱化样式，且不再依赖“等待中…”文案语义）。

## 目标 / 非目标

### Goals

- None（已由 `inference-pending-loading` 重新设计并接管交付）。

### Non-goals

- 不修改后端 API、候选生成、版本推测和 pending 语义。
- 不修改 `VersionTagsPopover` 查询参数和数据来源。
- 不引入新的 UI 文案或额外交互状态。

## 范围（Scope）

### In scope

- None

### Out of scope

- `crates/**`（Rust API / DB / worker）
- 部署配置、任务执行逻辑、通知链路

## 接口契约（Interfaces & Contracts）

### 接口清单（Inventory）

- None（已被 `inference-pending-loading` 覆盖）

### 契约文档（按 Kind 拆分）

- None

## 验收标准（Acceptance Criteria）

- None

## 非功能性验收 / 质量门槛（Quality Gates）

### Testing

- `bun test web/tests/versionDisplay.test.ts`
- `bun run --cwd web lint`
- `bun run --cwd web build`

## 风险 / 开放问题 / 假设（Risks, Open Questions, Assumptions）

- None（已被 `inference-pending-loading` 覆盖）
