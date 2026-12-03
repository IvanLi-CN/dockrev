# Dockrev Web/API：更新确认弹窗气泡层级与目标版本锁定

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 线上可复现：更新确认弹窗内悬浮版本号时，版本信息 popover 被弹窗遮罩层压在下面，不可见、不可交互。
- 严重风险：弹窗内「目标版本」可能与列表展示的候选版本不一致（异步加载候选列表后被前端静默改选），存在误更新到错误版本的风险。
- 一致性缺口：服务当前 tag 为 floating tag（`latest` / `stable`）时，`GET /api/services/:id/candidates` 对 tags 的排序可能走字典序，放大默认目标错选风险。

## 目标 / 非目标

### Goals

- 修复更新确认弹窗内 popover 层级：popover 必须显示在遮罩层之上。
- 修复默认目标版本：默认目标锁定为列表候选 `candidate.tag`（即 `initialTag`），candidates 异步加载完成后不得静默改选。
- 后端 `/api/services/:id/candidates` 在 floating tag 场景按 semver-first 排序（可解析版本优先、按版本降序），避免字典序导致候选顺序异常。

### Non-goals

- 不改 UI 结构/文案布局，不引入新的交互流程（仅修 bug）。
- 不改变 candidates 接口的返回结构，只调整顺序。

## 范围（Scope）

### In scope

- Web：popover 层叠修复；更新确认弹窗目标版本选择锁定 `initialTag`。
- API：floating tag 场景下 candidates 的 semver-first 排序与回归测试。
- Storybook：Playwright 回归。

### Out of scope

- 更新流程本身（执行、回滚、状态机）。
- 其他 overlay 的层级体系重构。

## 需求（Requirements）

### MUST

- 弹窗内版本 popover 在遮罩层之上可见且可交互。
- 默认目标版本等于列表候选 `candidate.tag`，异步候选加载完成后保持不变；提交的 `targetTag` 等于该值。
- floating tag 场景下 candidates 以 semver-first 排序。

## 行为规格

- 层级：popover 经 `createPortal(..., document.body)` 渲染，`.versionTagsPopover` 的 `z-index` 必须高于 `.modalOverlay`（当前取 `1100`，遮罩为 `1000`）。
- 目标锁定：`UpdateTargetSelect` 初始值取 `initialTag`（即 `svc.candidate.tag`）；候选列表异步返回后不得覆盖用户可见的初始选择。
- 提交：点击「执行更新」发送的 `targetTag` 等于当前 select 值，且该值来自列表候选。
- 排序：当前 tag 为 floating tag 时，candidates 先按 semver 可解析性分组，再按版本降序，非字典序；返回结构不变。

## 验收标准

- Given 更新确认弹窗已打开，When hover / click 版本号触发 popover，Then `.versionTagsPopover` 可见且不被 `.modalOverlay` 遮挡。
- Given 该服务列表候选为 `svc.candidate.tag`，When 打开确认弹窗并等待候选加载完成，Then select 的值仍为 `svc.candidate.tag`；点击「执行更新」发送的 `targetTag` 等于该值。
- Given 服务当前 tag=`latest` 且 registry tags 含 `v0.2.9` / `v0.2.10` / `v0.2.11`，When 调用 `/api/services/:id/candidates`，Then 返回顺序以 `v0.2.11` 为首（semver-first，而非字典序）。

## 验证

- `cargo test -p dockrev-api`
- `cd web && bun run lint`
- `cd web && bun run build`
- `cd web && bun run build-storybook && bun run test-storybook`

## 参考

- `web/src/App.css`
- `web/src/components/ServiceUpdateConfirmDetails.tsx`
- `web/src/pages/OverviewPage.tsx`
- `web/src/pages/ServicesPage.tsx`
- `web/src/pages/ServiceDetailPage.tsx`
- `web/src/stories/components/ServiceUpdateConfirmDetails.stories.tsx`
- `docs/specs/split-version-popovers/SPEC.md`（版本气泡拆分与 trigger 契约）
- `docs/plan/zt9ks:fix-update-confirm-modal-popover-target/PLAN.md`（pending delete approval）
