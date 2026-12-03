# Dev/CI：禁用默认端口（统一高位端口）

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

仓库内存在会使用工具默认端口启动的开发/测试服务（Vite `5173`、Storybook `6006`、Vite preview `4173`）。在多项目/多 worktree 并行开发时易冲突，且不符合“服务必须使用高位端口且需显式指定”的团队要求。

## 目标 / 非目标

### Goals

- 仓库内所有“会对本机开放监听”的开发/测试服务，默认绑定到显式指定的高位端口，不再落到工具默认端口。
- 端口分配与覆盖方式形成稳定契约（可实现、可测试），并在文档中成为单一事实来源。

### Non-goals

- 不引入“自动找空闲端口/动态端口分配”（仍以稳定、可预期的固定端口为主）。
- 不变更现有线上/部署对外端口语义（例如 `DOCKREV_HTTP_ADDR` 的现有默认值如继续满足“高位端口”即可）。
- Dockrev API：`DOCKREV_HTTP_ADDR` 当前默认已为高位端口（`0.0.0.0:50883`），本计划不调整其默认值。

## 范围（Scope）

### In scope

- `web/` 的 Vite dev server、Vite preview server、Storybook dev server、`test-storybook` 本地静态 server 的默认端口与覆盖方式。
- 端口相关环境变量/CLI 参数契约、脚本入口与冲突处理。
- `README.md`、`web/README.md` 及关联计划契约（如 `docs/plan/0002:storybook-theme-switching/contracts/cli.md`）的端口口径同步。

### Out of scope

- 自动/动态端口分配。
- 线上/部署对外端口语义调整；`DOCKREV_HTTP_ADDR` 默认值调整。

## 需求（Requirements）

### MUST

- `web/` 的 Vite dev server 不得使用默认端口 `5173`；必须默认使用高位端口且可覆盖。
- `web/` 的 Vite preview server 不得使用默认端口 `4173`；必须默认使用高位端口且可覆盖。
- `web/` 的 Storybook dev server 不得使用默认端口 `6006`；必须默认使用高位端口且可覆盖。
- `web/` 的 `test-storybook`（自起本地静态 server 的模式）不得使用 `6006`；必须默认使用高位端口且可覆盖。
- 覆盖方式需在契约中明确（环境变量/CLI 参数优先级、冲突处理、退出码）；文档建议“遇到冲突时显式指定端口（优先 env vars）”。

## 行为规格

- 端口分配（Dockrev 预留连续高位端口区间 `50884`–`50887`）分别用于 `web` 的 dev / preview / storybook / test-storybook。
- 集中定义端口值，避免散落在脚本与文档中；显式覆盖优先使用环境变量，CLI 参数透传需兼容 `bun run` / `npm run`。
- Vite：通过配置或 CLI `--port` 固定端口，并启用严格端口（`strictPort`）；端口被占用时严格失败而非自动换端口。
- Storybook：使用 CLI `--port` 与 `--exact-port` 语义，禁用“端口被占用自动改端口”的默认回退。
- 端口冲突行为：启动失败并非 0 退出，输出明确指向“端口冲突 + 如何显式指定端口”。
- 契约文档：`./contracts/cli.md`（四个服务的端口策略）、`./contracts/config.md`（统一端口配置入口）、`./contracts/README.md`。

## 验收标准

- 本机无相关占用时启动 `web` Vite dev server → 监听约定的高位默认端口，且不是 `5173`。
- 本机无相关占用时启动 `web` Vite preview server → 监听约定的高位默认端口，且不是 `4173`。
- 本机无相关占用时启动 Storybook dev server → 监听约定的高位默认端口，且不是 `6006`。
- 未指定 `--url` / `TARGET_URL` 时运行 `test-storybook` → 本地静态 server 监听约定的高位默认端口，且不是 `6006`。
- 端口被占用时启动上述任一服务 → 严格失败退出（非 0），输出明确指向“端口冲突 + 如何显式指定端口”。

## 验证

- 覆盖至少包括：默认端口行为、环境变量覆盖、参数透传覆盖、端口被占用时行为。
- Storybook 相关命令在新端口策略下保持可用且稳定（含 `build-storybook` 与 `test-storybook`）。
- 不引入新工具；沿用仓库既有 lint/typecheck/CI 流水线门槛。

## 参考

- `docs/plan/0010:no-default-ports/PLAN.md`（pending delete approval）
- `docs/plan/0010:no-default-ports/contracts/cli.md`
- `docs/plan/0010:no-default-ports/contracts/config.md`
- `docs/plan/0002:storybook-theme-switching/contracts/cli.md`
- `web/`
- `web/package.json`
- `README.md`
- `web/README.md`
