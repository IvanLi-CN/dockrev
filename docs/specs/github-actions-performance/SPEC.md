# GitHub Actions 构建提速

> 本主题合同已被 `Successor` 指定的后继文档取代；本文保留历史契约，实现事实见 `./IMPLEMENTATION.md`，演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 关键 workflows 为 `CI (PR)`（`.github/workflows/ci-pr.yml`）、`CI (main)`（`.github/workflows/ci-main.yml`）与 `Release`（`.github/workflows/release.yml`）。
- baseline：`Release` run `21197273148` 中 linux/amd64 二进制构建约 5 分钟，arm64 在同一时间点已运行超过 34 分钟；`CI (PR)` run `21196665469` 总耗时约 10 分钟，其中 `Release build check (PR)` 约 8 分钟；`CI (main)` run `21197239891` 的 `Lint & Checks` 约 2 分钟。
- 主要耗时来源：多个 job 重复执行 web build；`lint` 额外执行 `storybook build` + `playwright install --with-deps` + `test-storybook`；`pr-release-check` 先做 Rust musl release build 与 smoke，再做 Docker build，而 `Dockerfile` 又会重复 web/Rust 构建；arm64 在 QEMU 下编译。
- 关键事实：`crates/dockrev-api/build.rs` 在 `web/dist` 不存在时生成 placeholder `index.html`，Rust build/test 不强依赖 web build。

## 目标 / 非目标

### Goals

- 降低 `CI (PR)` 的 wall-clock，尤其是“后端改动为主”的 PR，并减少重复构建。
- 保持 CI 信心：默认不降低既有质量门槛；若用速度换覆盖率必须显式选择并写入验收标准。
- 让“为什么慢、慢在哪”可观测：区分 queue time 与 job/step runtime，并观察 cache hit/miss 收益。

### Non-goals

- 不改 Dockrev 业务功能、API 语义、数据模型。
- 不切换 CI 平台。
- 未明确同意前不引入付费/自建 runner。

## 范围（Scope）

### In scope

- 调整/重构 `.github/workflows/ci-pr.yml`、`.github/workflows/ci-main.yml`、`.github/workflows/release.yml`，减少重复工作并提升缓存命中率。
- 仅为提速目的对 `Dockerfile` 做等价改造（如 BuildKit cache mounts），前提是不改变最终产物与对外契约。
- 补充 CI job 划分、触发条件、cache 策略与验收口径文档。

### Out of scope

- 改造编译系统或引入全新构建工具链（如 Bazel）。
- 将性能优化扩展为完整的 CI/CD 体系重做。

## 需求（Requirements）

### MUST

- 给出至少 3 档优化方案（保守/均衡/激进），每档明确改动点、预期收益来源（减少重复、cache 提升、跳过重型步骤）与风险/回滚策略。
- 提供可通过 GitHub Actions 运行结果与日志直接验证的验收标准，不依赖本地猜测。
- 保持 `Release` 触发语义不变：仍由 `CI (main)` 成功后触发（`workflow_run`），cache 基础设施异常时输出可诊断错误。
- 若采用基于变更路径的 job gating，必须把规则写入接口契约，并覆盖 `.github/**`、`Dockerfile` 等边界。

### SHOULD

- 冷 cache 时间目标：后端改动为主的 PR `CI (PR)` wall-clock ≤ 6 分钟。
- 冷 cache 时间目标：`Release` wall-clock ≤ 20 分钟，且 arm64 构建相关步骤 ≤ 10 分钟。

## 行为规格

### 选定的均衡方案（方案 B）

- 将 CI 明确拆为 backend / frontend / docker 三类 job，按变更路径决定是否运行 frontend 与 docker，规则写入契约。
- 后端 job 不再执行 `npm ci` / web build。
- Docker build 校验仅在可能影响镜像的改动时运行，例如 `Dockerfile`、`.github/**`、`crates/**`、`src/**`、`deploy/**`。
- Docker build 启用 Buildx layer cache（GHA backend），cache 写入失败视为非致命（best-effort）。
- `Release` 的 arm64 产物在原生 `ubuntu-24.04-arm` runner 构建，移除 QEMU 下的 arm64 编译路径；若不可用则 fallback 到 `ubuntu-22.04-arm` 或自建 runner。
- Docker 采用“产物优先”打包：workflow 先构建 `web/dist` 并在编译二进制时嵌入，再把目标平台二进制写入 `dist/ci/docker/dockrev`；`Dockerfile` 仅 COPY 打包。

### 产物传递

- 默认在同一 job 内完成“构建产物 + docker build”，避免跨 job 串货。
- 必须跨 job 时使用 `actions/upload-artifact@v4` / `actions/download-artifact@v4`，artifact 命名包含 `${{ github.sha }}` 或 `${{ github.run_id }}`，下载后解包到固定目录。
- 目录约定：`dist/ci/docker/dockrev` 为目标平台 musl 二进制；`dist/ci/web-dist/` 存放 `web/dist` 内容（可选）。

## 验收标准

- Given 任意 PR 指向 `main`，When `CI (PR)` 运行，Then workflow 成功结束，且后端质量门槛（Rust fmt/clippy/test 等）结论可追溯。
- Given 任意合并到 `main`，When `CI (main)` 成功并触发 `Release`，Then Release 行为与既有口径一致，失败时输出可定位到具体 step 的错误。
- Given `Release` 产出 `linux/arm64` release binary，Then 构建在原生 arm64 runner 完成，不再出现 arm64 明显慢于 amd64 数十分钟。
- Given 一个 PR 仅修改后端代码且不涉及 `web/**`、`Dockerfile`、`.github/**`，When `CI (PR)` 运行，Then 前端重型 job（Storybook/Playwright）被跳过，整体 wall-clock 明显下降。
- Given 连续两次相同依赖输入的 Docker build，When 第二次触发 `docker/build-push-action`，Then 日志出现 cache hit/复用迹象且 step runtime 显著低于冷启动。
- Given 后端改动为主的 PR（`Release build check (PR)` 仍运行轻量打包校验），Then `CI (PR)` wall-clock ≤ 6 分钟。
- Given 合并到 `main`，Then `Release` wall-clock ≤ 20 分钟，arm64 构建相关步骤 ≤ 10 分钟。

## 验证

- 至少验证两类 PR：仅后端改动（gating 生效、后端检查完整）与仅前端改动（前端 job 仍运行且通过）。
- 用 re-run jobs 验证一次重复运行的 Docker build cache 命中行为。
- 不引入新质量工具；复用 Rust fmt/clippy/test、前端 lint/Storybook 测试与 Docker build 校验。
- 实测收益：`CI (PR)` run `21219660095` 约 1m41s（frontend + pr-release-check 被 gating 跳过）；`Release` run `21220384586` 约 3m03s（arm64 binaries 约 27s，runner `ubuntu-24.04-arm`）。

## 参考

- `.github/workflows/ci-pr.yml`
- `.github/workflows/ci-main.yml`
- `.github/workflows/release.yml`
- `.github/scripts/compute-version.sh`
- `.github/scripts/smoke-test.sh`
- `Dockerfile`
- `crates/dockrev-api/build.rs`
- `docs/plan/0005:github-actions-performance/PLAN.md`（pending delete approval）
