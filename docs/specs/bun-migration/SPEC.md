# Dev/CI：Bun 迁移（替代 npm）

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

仓库在本地开发、CI、Docker 构建与 hooks 中大量使用 npm（`npm ci` / `npm run` 与 `web/package-lock.json`），与“不要再使用 npm”的团队要求不一致。需要以 Bun 作为包管理与脚本入口，并以 Bun 作为 JS/TS 运行时，使仓库不再依赖 npm 与 node。

## 目标 / 非目标

### Goals

- 以 Bun 作为包管理与脚本入口，并以 Bun 作为 JS/TS 运行时（不再依赖 `npm ci` / `npm run`，也不要求系统安装 `node`）。
- 锁文件迁移为 Bun 锁文件，并在 CI 中使用冻结安装（frozen lockfile）确保可复现。
- 文档、CI、Dockerfile、hooks 中的命令口径统一。

### Non-goals

- 不做“无必要”的依赖升级；但若为满足“完全不使用 node（Bun runtime）”而出现不兼容，升级/替换工具链是必须完成的修复路径（见行为规格 Upgrade plan）。
- 不引入新的测试框架或质量工具。

## 范围（Scope）

### In scope

- `web/` 依赖安装与脚本执行、锁文件迁移。
- CI workflows 的 Bun 安装与执行策略。
- `Dockerfile` 与 `deploy/Dockerfile.web` 的 builder stage。
- `README.md`、`web/README.md`、`lefthook.yml`、`crates/dockrev-api/build.rs` 中的命令/提示口径。

### Out of scope

- 与目标无关的依赖升级或额外重构。
- 新测试框架或新质量工具。

## 需求（Requirements）

### MUST

- 仓库内的 JS 依赖安装与脚本执行默认使用 Bun（不再要求/依赖 npm 与 node）。
- 若发现 Storybook / Playwright / Vite / test-storybook 等在 Bun runtime 下不兼容：必须按 Upgrade plan 做最小必要的升级/替换，直到满足验收标准。
- CI 中不再调用 `npm ci` / `npm run`（改为 Bun 等价命令），并具备可复现安装门槛（frozen lockfile）。
- `Dockerfile` 与 `deploy/Dockerfile.web` 中不再使用 Node 基础镜像与 npm 命令，改为 Bun 等价路径。
- 文档与 hooks（如 `lefthook.yml`）中不再出现 npm 作为推荐/默认路径。

## 行为规格

- 命令契约：`bun install` + `bun run <script>`；覆盖 lint/build/storybook/build-storybook/test-storybook 以及 commitlint。
- 锁文件契约：使用文本锁文件 `bun.lock` / `web/bun.lock` 替代 `package-lock.json` / `web/package-lock.json`。
- CI 契约：使用 `oven-sh/setup-bun@v2`，按 `bun-version: latest` 安装（与“始终最新”策略一致）；安装使用 frozen lockfile（`bun install --frozen-lockfile`），必要时以 `bunx` 执行工具。
- Docker 构建契约：Node builder stage 迁移为 Bun builder stage，构建结果一致（功能与产物路径不变）。
- Upgrade plan（仅在不兼容时执行，且升级即为必须的修复动作；最小必要变更）：
  1. Playwright：升级 `playwright` 并同步浏览器安装步骤，解决运行时/安装链路问题。
  2. Storybook：升级 `storybook`、`@storybook/*`、`@storybook/test-runner`，解决 Bun 下 CLI/runner 兼容性。
  3. Vite：升级 `vite` 与相关 plugins，解决 dev/build/preview 行为差异。
  4. TypeScript/ESLint 等：仅在工具链版本差异导致无法运行时升级。
- 每次升级必须在计划的 Change log 记录“为什么必须升级 + 升级范围 + 验证项”，且不得破坏命令契约与端口策略（`no-default-ports`）。
- 迁移过程中若 Bun runtime 兼容性问题只能通过升级/替换前端工具链解决，必须按 Upgrade plan 执行并记录，不引入无关重构。

## 验收标准

- 未安装 npm 与 node 时，在仓库与 `web/` 执行依赖安装与常用脚本（lint/build/storybook/build-storybook/test-storybook、commitlint）均可通过 Bun 完成。
- CI 执行 PR 校验时不再出现 `npm ci` / `npm run`，并使用 frozen lockfile 安装策略。
- 构建包含 web 产物的镜像时 Dockerfile 不再使用 npm，且构建结果一致（功能与产物路径不变）。
- 迁移中通过升级/替换前端工具链解决 Bun 兼容性时，变更被记录且在 Change log 中说明，最终满足“不使用 node”的验收标准。

## 验证

- 迁移不应降低现有 CI 覆盖：`web` 的 lint/build/storybook build/test 仍需通过。
- 不引入新工具；沿用仓库既有 lint/typecheck/CI 门槛。
- 文档口径检查：`README.md`、`web/README.md`、`lefthook.yml`、`.github/workflows/*.yml`、`Dockerfile`、`deploy/Dockerfile.web`、`crates/dockrev-api/build.rs`。

## 参考

- `docs/plan/0011:bun-migration/PLAN.md`（pending delete approval）
- `docs/plan/0011:bun-migration/contracts/cli.md`
- `docs/plan/0011:bun-migration/contracts/file-formats.md`
- `bun.lock`
- `web/bun.lock`
- `.github/workflows/ci-pr.yml`
- `.github/workflows/ci-main.yml`
- `.github/workflows/release.yml`
- `Dockerfile`
- `deploy/Dockerfile.web`
- `lefthook.yml`
- `crates/dockrev-api/build.rs`
- `README.md`
- `web/README.md`
