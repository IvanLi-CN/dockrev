# Dockrev Web：版本 tags 气泡触发区域仅文本生效

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 版本候选 tags 气泡（`VersionTagsPopover`）用于展示 `? → <candidate>` 对应的 tags。
- 触发器命中区域覆盖了整行/整格的空白区域，指针划过空白也会打开气泡，造成误触并干扰阅读。

## 目标 / 非目标

### Goals

- 触发区域（hover / click）仅覆盖可见文本的包围区域（例如 `? → unstable` 这一行文字本身）。
- 空白区域不触发气泡；行点击进入 Service 详情的行为保持不变。
- 保持既有交互：hover 打开、click 固定、`ESC` / 点外部关闭。

### Non-goals

- 不调整气泡内容渲染、候选列表加载策略或 digest→tags 聚合逻辑。
- 不调整 hover 关闭延迟，也不改为纯 click 交互。

## 范围（Scope）

### In scope

- `VersionTagsPopover` trigger 的布局与命中区域收窄，不再横向拉伸覆盖整格。
- `OverviewPage` / `ServicesPage` 仅受 trigger 命中范围变化影响，逻辑不改。

### Out of scope

- 气泡数据加载与内容结构。
- 其他 popover 的交互模式。

## 需求（Requirements）

### MUST

- 同一单元格内、文本之外的空白区域 hover 不打开气泡。
- 指针进入候选版本文本区域时打开气泡；click 可固定；关闭行为符合既有逻辑。

## 行为规格

- 命中区域：trigger 使用内联文本宽度（不 `stretch` 到单元格宽度），指针判定以文本包围盒为准。
- 交互基座沿用 `VersionTagsPopover` 的 hover 打开 / click 固定 / `ESC` 与外部点击关闭规则，见 `docs/specs/version-tags-popover/SPEC.md`。
- 行交互：点击文本以外但仍属该行的区域照常进入 Service 详情。

## 验收标准

- Given Overview / Services 列表存在候选版本触发器，When 指针悬浮在同一单元格内文本之外的空白区域，Then 气泡不会打开。
- Given 指针悬浮在候选版本文字上，When 指针进入文字区域，Then 气泡会打开；点击可固定；关闭行为符合既有逻辑。

## 验证

- `web` 的 `lint` 与 `build` 通过。
- 手工检查：触发区域与视觉一致，不出现空白误触。

## 参考

- `web/src/components/VersionTagsPopover.tsx`
- `web/src/pages/OverviewPage.tsx`
- `web/src/pages/ServicesPage.tsx`
- `web/src/App.css`
- `docs/specs/version-tags-popover/SPEC.md`（气泡交互与数据契约基座）
- `docs/plan/9as6k:tag-popover-trigger-text-only/PLAN.md`（pending delete approval）
