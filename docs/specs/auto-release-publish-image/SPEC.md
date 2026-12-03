# 自动发布与 GHCR 镜像同步发布

> 本主题合同已被 `Successor` 指定的后继文档取代；本文保留历史契约，实现事实见 `./IMPLEMENTATION.md`，演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- `Release` workflow（`.github/workflows/release.yml`）在 `main` 的 `CI (main)` 成功后通过 `workflow_run` 触发，并构建、推送 Docker 镜像到 GHCR。
- 需要冻结“自动发布”与“镜像发布”的同步语义：发布链路失败时，是否允许出现 GitHub Release 已创建/更新但 GHCR 镜像未推送（或相反）的不一致状态。

## 目标 / 非目标

### Goals

- 冻结同步语义与失败策略，明确 fail-fast/原子性边界。
- 冻结 GHCR 镜像命名、tag 规则（含 `latest` 口径）与多架构平台范围，形成可引用契约。
- 让 CI/CD 行为可验证：PR 阶段可预演“会发布的镜像构建”（不 push），main/release 触发时发布链路可重复运行且行为可预测。

### Non-goals

- 不改 Dockrev 业务功能、API 语义、数据模型。
- 不新增发布渠道（如 Docker Hub、Homebrew、系统包仓库）。
- 不扩展更多平台或架构。

## 需求（Requirements）

### MUST

- 自动发布路径（`workflow_run`）必须发布 GHCR 镜像，镜像 tags 至少包含发布版本 tag `<APP_EFFECTIVE_VERSION>`。
- 不得存在 `release: published` 触发路径，避免手动/兜底发布造成口径分叉。
- 同步语义必须明确且可测试：不允许“GitHub Release 与 GHCR 镜像不一致”的半发布状态。
- 原子性边界：镜像 push 成功是创建/更新 Release 的前置条件；镜像失败不得触发 Release 侧变更。
- 发布行为必须可追溯：镜像写入版本元数据（OCI labels），并将 git revision/source 链接到仓库。
- PR 校验必须包含镜像构建（`push: false`），提前发现 Dockerfile/构建问题。
- 在创建/更新 GitHub Release 或上传 assets 阶段失败时，workflow 必须失败并输出清晰错误（指明失败步骤/原因/如何重试），且不执行任何镜像清理/回滚动作。

## 行为规格

- 发布顺序：先 build + push GHCR 镜像，成功后再创建/更新 GitHub Release 及上传 assets。
- 发布验证以镜像 push 成功为准，不额外增加 `docker pull` / `docker inspect` 二次验证。
- 允许的残留状态：镜像已推送成功但 GitHub Release 创建/更新失败；此时保留已推送镜像，workflow 直接失败并输出清晰错误，不做镜像清理或回滚。
- GitHub Release assets 采用替换式上传，保证重复运行幂等。

## 验收标准

- Given 合并一个提交到 `main`，When `CI (main)` 成功且触发 `Release`，Then GHCR 存在 `ghcr.io/<owner>/dockrev:<APP_EFFECTIVE_VERSION>`（多架构按契约），并包含 OCI labels 的版本与 revision/source。
- Given `Release` workflow 结束，Then 不存在半发布：镜像未 push 成功则不会创建/更新 GitHub Release（含 assets）；GitHub Release 已创建/更新则对应版本镜像必已发布成功。
- Given 有一个 PR 指向 `main`，When `CI (PR)` 运行，Then 执行 Docker 镜像构建校验（`push: false`）且构建成功。
- Given 自动发布链路在创建/更新 GitHub Release 或上传 assets 阶段失败，Then workflow 失败并输出清晰错误，且不执行镜像清理/回滚。

## 验证

- CI 必须包含 PR 阶段 Docker build 校验（不 push）。
- main/release 阶段执行 Docker build + push，并按同步语义约束 fail-fast。
- 复用仓库既有 lint/tests 质量检查，保证发布链路仅在其通过后触发。

## 参考

- `.github/workflows/release.yml`
- `.github/workflows/ci-main.yml`
- `.github/workflows/ci-pr.yml`
- `.github/scripts/compute-version.sh`
- `README.md`
- `docs/plan/0004:auto-release-publish-image/PLAN.md`（pending delete approval）
