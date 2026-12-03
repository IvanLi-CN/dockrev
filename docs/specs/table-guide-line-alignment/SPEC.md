# Dockrev Web：表格左侧引导线对齐

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- Overview 与 Services 列表使用「左侧引导线 + 圆点」表达 stack 内 services 的分组结构。
- 引导线分段位置由前端硬编码常量计算（row height / gap 等），当行高因字体、line-height、padding 调整或文本换行而变化时，引导线与圆点错位。

## 目标 / 非目标

### Goals

- 修复错位：引导线与每行圆点在视觉上对齐。
- 保持「每行两行内容高度」的行高设计约束，不引入基于 DOM 尺寸的逐行动态测量。
- 避免在 TS/TSX 中重复硬编码行高常量，降低字体/间距调整导致的漂移风险。

### Non-goals

- 不改变表格信息结构（列 / 字段 / 交互）。
- 不引入复杂的视觉回归系统（如全量 screenshot diff gating）。

## 范围（Scope）

### In scope

- `OverviewPage` / `ServicesPage`：引导线渲染从 JS 逐段计算 top / height 改为 CSS 驱动（token 化 + 可重复背景）。
- service name 最多两行 clamp，避免文本撑破既定行高。
- 最小验证：Playwright 基于 Storybook story 确认对齐不再漂移。

### Out of scope

- 为每个 stack / service 做运行时 DOM 测量并实时重算引导线。

## 需求（Requirements）

### MUST

- Overview / Services 两处列表在常见数据与长 service 名场景下，引导线与圆点保持对齐。
- 行高保持「两行内容高度」约束；超长文本最多展示两行（第二行截断）。
- 对齐策略由样式 token 单点控制，避免改 CSS 后忘记同步 TS 常量。

## 行为规格

- 引导线：由 CSS 变量驱动的重复背景图案（`--dockrev-table-guide-center-x`、`--dockrev-table-guide-line-width`、`--dockrev-table-guide-dot-size`、`--dockrev-table-guide-bullet-gap`）分段渲染，在每个圆点周围留出空隙，不使用 JS 逐段设置 top / height。
- 行高：由 `--dockrev-table-font-size`、`--dockrev-table-line-height`、`--dockrev-table-row-lines: 2`、`--dockrev-table-row-pad-y`、`--dockrev-table-row-line-gap` 组合出 `--dockrev-table-row-height`，被引导线与行布局共同复用。
- 文本：service name 最多两行（`-webkit-line-clamp: 2`），第二行截断，不改变行高。
- 调整字体/间距时只改 token，引导线随行高自动对齐。

## 验收标准

- Given 进入 Overview 与 Services 列表，When 存在多条 service 且 service 名较长需要换行，Then 左侧引导线分段与每行圆点保持对齐，不出现上下偏移。
- Given 仅调整字体 / line-height / padding（仍维持两行高度约束），When 页面重新渲染，Then 引导线仍能正确对齐，无需修改 TS 常量。

## 验证

- Playwright：打开 Storybook 的 Overview / Services 相关 story，做基础截图或几何断言，确认 guide 与圆点不再错位。

## 参考

- `web/src/App.css`
- `web/src/pages/OverviewPage.tsx`
- `web/src/pages/ServicesPage.tsx`
- `web/src/stories/pages/OverviewPage.stories.tsx`
- `web/src/stories/pages/ServicesPage.stories.tsx`
- `docs/plan/9m2ra:table-guide-line-alignment/PLAN.md`（pending delete approval）
