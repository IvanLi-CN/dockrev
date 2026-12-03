# Storybook：组件覆盖与主题切换

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

仓库的前端工程 `web/`（Vite + React + TypeScript）缺少用于组件/页面可视化回归与状态覆盖的 Storybook。需要补齐 Storybook，并在 Storybook UI 内提供主题切换，以便在 Light/Dark 等主题下快速检查布局、页面与组件的不同状态呈现。

## 目标 / 非目标

### Goals

- 在 `web/` 内引入 Storybook（React + Vite），提供稳定的本地开发入口。
- Storybook 覆盖 layout（布局）、pages（页面）与其他 UI 组件（含其关键状态）。
- Storybook 提供主题切换（toolbar），可在不同主题下预览同一组 stories（`light` / `dark`）。
- 应用本身支持显式主题（不依赖仅 `prefers-color-scheme` 的系统模式），并与 Storybook 共用同一套主题机制。
- 建立可持续的 stories 组织与新增规范，让后续新增组件/页面能自然接入。

### Non-goals

- 不在本计划内发明/实现新的 UI 组件库或设计系统（除非为 Storybook/主题切换最小必要的适配）。
- 不引入视觉回归平台（Chromatic 等）或截图基线管理（可作为后续计划）。
- 不发布/托管 Storybook（仅保证本地可用；如需部署另开计划）。

## 范围（Scope）

### In scope

- `web/` 的 Storybook 依赖、配置（`web/.storybook/*`）、scripts 与 story 文件约定。
- Storybook toolbar 主题切换，以及应用内主题切换入口与持久化。
- layout / pages / components 的 stories 与代表性状态覆盖。
- CI 中的 `build-storybook` 与 `test-storybook` 校验。

### Out of scope

- 生产构建与运行时行为变更（Storybook 仅为 dev tool）。
- 新 UI 组件库/设计系统的发明、视觉回归平台、Storybook 托管部署。

## 需求（Requirements）

### MUST

- Storybook 必须作为 `web/` 的 dev tool 引入，不影响生产构建与运行。
- 必须提供 Storybook 脚本入口：本地启动、构建静态 Storybook（离线预览/未来部署）、运行 Storybook 自动化测试（CI）。
- Storybook 必须加载 `web/` 前端的全局样式（例如 `web/src/index.css`）以保持视觉口径一致。
- Storybook 必须提供主题切换（toolbar）：至少支持 `light` / `dark`；切换后对所有 stories 生效，且切换 stories 时保持不变。
- 应用主题必须可被显式设置（不依赖系统主题）：主题值为 `light` / `dark`，通过稳定的 DOM hook 应用，Storybook 与 App 共用。
- 应用必须提供主题切换入口（UI）：可在任意页面/主要入口切换 `light` / `dark`，切换结果需持久化（刷新后仍保持）。
- Storybook 内容覆盖范围必须包含 layout / pages / components（以实现当下仓库实际存在者为准），并为每个对象提供其“代表性状态”的 stories。
- 引入 Storybook 后既有质量门槛不得退化：`web/` 的 `npm run lint` 与 `npm run build` 仍可通过。
- CI 必须包含 Storybook 自动化校验：`npm run build-storybook` 与 `npm run test-storybook` 均通过。

## 行为规格

- 主题 DOM hook：统一使用 `data-theme` 属性并同步 `color-scheme`，App 与 Storybook 共用该机制。
- Storybook 侧配置：`web/.storybook/*` 定义全局样式加载、toolbar 主题切换与预览装饰器；主题状态在切换 story 之间保持。
- 应用侧：主题值持久化（刷新后保持），主题切换入口位于主要入口/任意页面可及位置。
- 脚本契约：`npm run storybook`、`npm run build-storybook`、`npm run test-storybook`。
- story 文件约定：`*.stories.tsx` 的路径与命名遵循 `web/` 既有目录组织（layout / pages / components）。
- “代表性状态”最小覆盖口径：
  - Base：默认态。
  - Disabled：不可用态（若组件支持交互/输入）。
  - Loading / Skeleton：加载态（若涉及异步数据）。
  - Empty：空数据态（若展示集合数据）。
  - Error：错误态（若展示错误信息）。
  - Variants：对用户可见且常用的 variant（如 size/intent），每类组件至少覆盖 1–2 个最常用 variant。

## 验收标准

- `npm run storybook` 正常启动，Sidebar 至少能看到一个来自 `web/src` 的 story。
- toolbar 从 `light` 切到 `dark`（或相反）后，预览区主题随之改变（背景/前景/控件等），切换到其它 stories 后主题设置保持不变。
- 任一 in-scope 的 UI 对象（layout/page/component）可在 Sidebar 定位，并包含其“关键状态”的 story。
- `npm run lint` 与 `npm run build` 均通过。
- CI 中 `npm run build-storybook` 与 `npm run test-storybook` 均通过。
- 应用内主题切换后页面主题立即变化，刷新页面后仍保持该主题。

## 验证

- 交付门槛：`web/` 的 `npm run lint` 通过；`npm run build` 通过；`npm run storybook` 可用；`npm run build-storybook` 可用；CI 中 `npm run test-storybook` 通过。
- 文档：`web/README.md` 补齐 Storybook 使用方式与新增 stories 约定；如有文档写明“未引入 Storybook”需同步更新。
- 不强制引入新的测试框架，以仓库既有约定为准。

## 参考

- `docs/plan/0002:storybook-theme-switching/PLAN.md`（pending delete approval）
- `docs/plan/0002:storybook-theme-switching/contracts/cli.md`
- `docs/plan/0002:storybook-theme-switching/contracts/file-formats.md`
- `web/`
- `web/src/index.css`
- `web/.storybook/`
- `web/package.json`
- `web/README.md`
