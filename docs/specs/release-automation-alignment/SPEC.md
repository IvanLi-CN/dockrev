# CI/CD 发布对齐：单镜像、Release Assets 与嵌入式 Web

> 本主题合同已被 `Successor` 指定的后继文档取代；本文保留历史契约，实现事实见 `./IMPLEMENTATION.md`，演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 仓库已有 `.github/workflows/ci.yml`，意图在 `main` 上自动创建 tag 与 GitHub Release，并发布 Docker 镜像到 GHCR。
- 现状存在“流程口径与仓库实际结构未对齐”的风险：Dockerfile 路径与镜像形态可能不一致，导致自动发布不可用或不可重复。
- 目标是对标参考仓库 `IvanLi-CN/tavily-hikari` 的发布方式，明确 Dockrev 的目标产物、触发策略与验收标准。

## 目标 / 非目标

### Goals

- 明确 Git tag、GitHub Release、GHCR 镜像与 Release assets 的创建策略和命名规则。
- 在 PR 阶段提供“可预演”的发布链路构建校验，避免合并后才发现 Dockerfile 不可用。
- 保持版本号口径稳定（以 `Cargo.toml` 与 `compute-version` 逻辑为准），并保证发布流程可幂等运行。
- 对标 `tavily-hikari`，补齐 release 事件触发、web 构建时机与 Dockerfile 形态的差异并给出明确取舍。

### Non-goals

- 不改动 Dockrev 业务功能与 API 语义。
- 不引入新的发布平台或渠道（如 crates.io、Homebrew、APT）。
- 不扩展到 `linux/amd64` + `linux/arm64` 之外的平台或架构。

## 需求（Requirements）

### MUST

- 稳定产出版本号 `APP_EFFECTIVE_VERSION`（不带 `v` 前缀），并形成一致的 tag `<semver>`。
- `main` 上的自动发布必须：通过 lint/tests 后才进入发布步骤；tag/Release 创建具备幂等性；GHCR 镜像 tag 至少包含版本 tag。
- Docker 发布产物仅允许单镜像 `ghcr.io/ivanli-cn/dockrev`，禁止 `dockrev-api`/`dockrev-web` 双镜像；镜像 tags 至少包含 `<APP_EFFECTIVE_VERSION>` 与默认分支的 `latest`。
- GitHub Release 必须附带二进制 assets，命名与内容符合契约：`linux/amd64` 与 `linux/arm64` 同时提供 `gnu` 与 `musl` 变体，二进制名固定为 `dockrev`。
- 发布镜像必须写入版本元数据（OCI labels），并在 API 层提供 `GET /api/version` 版本口径。
- Web UI 必须由服务端进程直接提供：`GET /` 返回 HTML，`/assets/*` 等静态资源可访问，资源来自嵌入二进制的构建产物而非运行时文件系统。
- CI 构建后必须执行 smoke test：启动服务端进程，`GET /api/health` 返回 `ok`，`GET /` 返回可加载的 HTML。
- PR 阶段必须执行不推送的发布链路构建校验，至少验证目标 Dockerfile 可按计划的镜像形态构建成功。
- 版本策略必须明确：版本 base 来自 `Cargo.toml`；自计划 `0006` 起 bump 等级由 PR 意图标签决定，`Cargo.toml` 仅作为无语义 tag 时的 base fallback。

### SHOULD

- 发布流程尽量只依赖 `secrets.GITHUB_TOKEN`，workflow permissions 最小化：仅发布步骤使用 `contents: write` / `packages: write`。
- PR 阶段打印并留存 4 个 targets（amd64/arm64 × gnu/musl）的产物体积，用于评估体积回归。

## 行为规格

### 唯一发布流程

- 统一版本变量：`APP_EFFECTIVE_VERSION=<semver>`，无 `v` 前缀。
- 触发：仅 `workflow_run`（`CI (main)` 成功后自动发布），不保留 `release: published` 路径。
- 自动发布步骤顺序：
  1. `lint` + `unit-tests`
  2. 运行 `.github/scripts/compute-version.sh` 得到 `APP_EFFECTIVE_VERSION`，创建/推送 tag `${APP_EFFECTIVE_VERSION}`（已存在则跳过）
  3. 构建 Web（`npm ci` + `npm run build`）
  4. 构建 4 个 Release assets targets 并生成 `sha256`
  5. 运行 smoke test（至少 linux/amd64 实际运行产物，web/health/version 三项通过）
  6. 构建并推送 GHCR 单镜像 `ghcr.io/ivanli-cn/dockrev`，平台 `linux/amd64,linux/arm64`，tags 为 `${APP_EFFECTIVE_VERSION}` + `latest`
  7. 创建或更新 GitHub Release，并采用替换式上传（`ncipollo/release-action@v1` 的 `allowUpdates` + `replacesArtifacts`）

### 镜像内 CLI/Compose（冻结口径）

- 最终镜像 base 为 `alpine:3.20`。
- 通过多阶段构建从 `docker:29-cli` 拷贝 `docker` CLI 与 `docker compose` 插件，并提供 `docker-compose` 命令，以匹配默认 `DOCKREV_COMPOSE_BIN=docker-compose`。
- Docker Engine 连接优先级：设置 `DOCKER_HOST` 时由 CLI/Compose 使用该值（用于 `docker-socket-proxy`）；否则使用默认 unix socket（要求挂载 `/var/run/docker.sock`）。

## 验收标准

- Given 合并一个提交到 `main`，When CI 通过并进入发布阶段，Then 若目标 tag 不存在则自动创建并推送，且创建对应 GitHub Release（含自动生成的 release notes）。
- Given 合并一个提交到 `main`，When 发布阶段推送镜像，Then GHCR 存在与本次版本一致的单镜像 `ghcr.io/ivanli-cn/dockrev`，tag 至少包含 `<APP_EFFECTIVE_VERSION>`。
- Given 合并一个提交到 `main`，When 创建 GitHub Release，Then 附带二进制 assets，同时包含 gnu+musl 的 linux/amd64+arm64。
- Given 有一个 PR 指向 `main`，When CI 在 PR 上运行，Then 执行发布链路构建校验（不 push）且构建成功。
- Given 已发布的单镜像在运行中，When 调用 `GET /api/version`，Then 返回的 `version` 与 `APP_EFFECTIVE_VERSION` 一致。
- Given 已发布的单镜像存在，When 通过 `docker inspect` 查看 OCI labels，Then `org.opencontainers.image.version` 与发布版本一致。
- Given CI 构建完成后运行 smoke test，Then `GET /api/health` 返回 `200` 且 body 为 `ok`，`GET /` 返回 `200` 与可识别的 HTML 结构。
- Given 发布流程被重复触发且 tag 已存在，Then 行为明确可预测：安全跳过 tag 创建并继续，或在不破坏仓库状态的前提下失败并给出明确原因。

## 验证

- 保持既有质量门槛：`cargo fmt --check`、`cargo clippy -D warnings`、`cargo test --all-features`。
- PR 阶段新增发布相关构建校验：目标 Dockerfile 可构建，并留存 4 个 targets 的体积。
- 以 `GET /api/health`、`GET /` 与 `GET /api/version` 的 smoke 结果作为端到端运行验证。

## 参考

- `.github/workflows/ci.yml`
- `.github/scripts/compute-version.sh`
- `.github/scripts/smoke-test.sh`
- `Dockerfile`
- `deploy/docker-compose.yml`
- `README.md`
- `deploy/README.md`
- `docs/plan/0003:release-automation-alignment/PLAN.md`（pending delete approval）
