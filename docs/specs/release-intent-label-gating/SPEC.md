# 发布意图标签与自动发版限制

> 本主题合同已被 `Successor` 指定的后继文档取代；本文保留历史契约，实现事实见 `./IMPLEMENTATION.md`，演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 当前自动发布链路为 `CI (main)` 成功后通过 `workflow_run` 触发 `Release`。
- `Release` 总是计算版本并发版：创建 tag、推送 GHCR 镜像、创建/更新 GitHub Release + assets。
- `.github/scripts/compute-version.sh` 以 `Cargo.toml` 版本（当时为 `0.1.0`）为 base，tag 已存在时自动递增 patch；仓库同时存在 `vX.Y.Z` 与 `X.Y.Z` 两种 tag 形态，二者都被视为占用。
- 问题：仅含文档/设计变更的合并也会触发发版，产生版本噪音；版本 bump 只能自动 patch，无法表达 minor/major。

## 目标 / 非目标

### Goals

- 合并到 `main` 的提交必须可判定“是否允许自动发版”，且判定对维护者可见、对 CI 可强制。
- 文档/设计类变更不得触发自动发版（不创建 tag/Release，不推送版本镜像 tag）。
- 实现类变更通过 PR 标签显式声明 bump 等级（major|minor|patch），由 CI 计算并发布新版本。
- 无法关联 PR 的 `push main` 默认跳过自动发版，仅保留 CI 检查与构建。

### Non-goals

- 不重做既有 Release 产物形态（GHCR 镜像名/tag、Release assets、smoke test、web embed 沿用已冻结契约）。
- 不引入新的版本管理工具链（changesets / semantic-release 等）。
- 不讨论“一个 merge commit 关联多个 PR”的复杂仲裁；该场景按保守跳过处理。

## 需求（Requirements）

### MUST

- 标签契约为互斥且必须 1 个：`type:docs|type:skip|type:patch|type:minor|type:major`。
- 所有目标为 `main` 的 PR 必须且只能包含 1 个意图标签；缺失、冲突或未知标签必须在 PR 阶段被 CI 拦截并失败。
- `type:docs` 与 `type:skip` 合并到 `main` 后不得触发自动发版（tag / GitHub Release / 版本镜像 tag）。
- `type:patch|type:minor|type:major` 合并到 `main` 后允许自动发版，并按标签计算新版本号。
- 无关联 PR 的 `push main` 必须跳过自动发版，可继续跑 lint/tests。
- GitHub API 临时失败/超时必须跳过自动发版，并输出可排障日志。
- 若 `GITHUB_SHA` 关联到多个 PR（无法唯一仲裁），必须跳过自动发版，并输出可排障日志。
- 版本号计算：base version 取语义版本最大 tag（识别 `vX.Y.Z` 与 `X.Y.Z`，忽略非语义 tag）；无 tag 时 fallback 到 `Cargo.toml` 的 version。
- bump 规则：major → `(X+1).0.0`，minor → `X.(Y+1).0`，patch → `X.Y.(Z+1)`；目标 tag 为 `<semver>`。
- 唯一性：目标 tag 已存在（含 legacy `v` 前缀视为占用）时，继续递增 patch 直到未占用版本。
- CI 日志必须输出：识别到的 PR、意图标签、`should_release`、`bump_level`、base version、目标版本与目标 tag。

## 行为规格

- PR 阶段：`CI (PR)` 运行 label gate，强制“必须且只能有一个意图标签”。
- Release 阶段：`Release` 运行 release intent 判定，将 `push main` 映射为 `should_release` 与 bump 等级；`should_release=false` 时整条发版链路跳过。
- 脚本入口：新增 `.github/scripts/label-gate.sh`、`.github/scripts/release-intent.sh`，并修改 `.github/scripts/compute-version.sh` 支持 `BUMP_LEVEL` 与 base=max tag。
- 权限最小化：读取 commit 关联 PR 使用 `pull-requests: read`；读取 PR labels 使用 `issues: read` 或 `pull-requests: read`。
- 安全边界：PR label gate 不得执行来自 PR checkout 的仓库脚本；实现采用 `pull_request` 事件且不检出 PR 代码，避免 PR 修改 gate 脚本绕过约束，并使用稳定的 `concurrency` key（`${{ github.event.number }}`）。

## 验收标准

- Given 一个 PR 合并到 `main` 且带 `type:docs`，When `CI (main)` 成功触发 `Release`，Then 不创建 tag、不创建/更新 GitHub Release、不推送任何版本镜像 tag，并输出 `should_release=false` 的判定依据。
- Given 一个 PR 合并到 `main` 且带 `type:patch`，Then `Release` 创建一个新的唯一 `<semver>` tag、推送对应版本镜像 tag，并创建/更新 GitHub Release（保持既有产物契约）。
- Given 一个 PR 同时存在多个意图标签，When `CI (PR)` 运行，Then label gate 失败并提示“必须且只能有一个意图标签”。
- Given 一个 PR 试图通过修改 `.github/scripts/label-gate.sh` 绕过 gate，When `PR Label Gate` 运行，Then gate 仍使用可信代码路径执行校验，不能被绕过。
- Given 一个提交 push 到 `main` 且无法关联任何 PR，Then `Release` 跳过自动发版并输出 “no PR” 判定。
- Given 判定发布意图时遇到 GitHub API 超时/失败，或返回多个关联 PR，Then `Release` 跳过自动发版并输出清晰可排障日志（含错误原因/返回 PR 数量）。

## 验证

- `label-gate`：覆盖缺失/冲突/未知/合法四类输入。
- `release-intent`：覆盖“有关联 PR 且标签合法”与“无 PR”两类场景。
- `compute-version`：覆盖 base selection、bump math、tag 冲突重试。
- 不引入新工具链，复用现有 CI 环境（bash + git + curl）。

## 参考

- `.github/workflows/ci-pr.yml`
- `.github/workflows/ci-main.yml`
- `.github/workflows/release.yml`
- `.github/scripts/compute-version.sh`
- `README.md`
- `docs/plan/0006:release-intent-label-gating/PLAN.md`（pending delete approval）
