# 拆分 Dockrev / dockrev-supervisor 镜像

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 当前生产部署中 `dockrev` 与 `dockrev-supervisor` 复用同一个镜像（同仓库同 tag，通过 `command` 选择二进制）。
- 这种复用使“更新 supervisor（latest）”与“Dockrev 版本意图（由 compose 声明）”在运维心智上耦合，并在某些情况下引发联动升级风险。

## 目标 / 非目标

### Goals

- 发布新的 supervisor 镜像仓库 `ghcr.io/ivanli-cn/dockrev-supervisor`。
- supervisor 镜像默认启动 `dockrev-supervisor`，无需额外 `command`。
- 现有 Dockrev 镜像 `ghcr.io/ivanli-cn/dockrev` 保持不变（仍可运行 `dockrev`，可选保留 supervisor 二进制以兼容历史部署）。
- `Release` workflow 在同一版本号下同时发布两个镜像（tag + latest 策略见验收标准）。

### Non-goals

- 不更改 Dockrev self-upgrade 的标签范围/策略定义。
- 不引入新的部署配置管理机制（不要求写回 compose/.env，不要求运维新增 override 参数）。
- 不改变现有 API/UI 的行为与路由。

## 范围（Scope）

### In scope

- `Dockerfile` 增加 supervisor 独立镜像 target（artifact-first 形态）。
- GitHub Actions `Release` workflow 同步构建并推送 `dockrev` 与 `dockrev-supervisor` 两个镜像。
- `deploy/docker-compose.yml` 与相关 README 更新为“分镜像”示例。
- `README.md` 更新“Releases / Images”口径。

### Out of scope

- 重新设计版本选择 UI（例如限制输入 tag）。
- 更改 supervisor 对 target compose 的发现/消歧逻辑。

## 需求（Requirements）

### MUST

- `Release` workflow 产出版本 `X.Y.Z` 时，同时推送 `ghcr.io/ivanli-cn/dockrev:X.Y.Z`（保持现有行为）与 `ghcr.io/ivanli-cn/dockrev-supervisor:X.Y.Z`。
- supervisor 镜像同时推送 `:latest`，用于生产“总是最新执行器”的部署意图。
- supervisor 镜像默认 `CMD` 为 `dockrev-supervisor`；`Dockerfile` 提供独立的 supervisor target。
- 使用 `deploy/docker-compose.yml` 的分镜像示例时，supervisor 容器使用 `dockrev-supervisor` 镜像且无需覆写 `command`，Dockrev 容器使用 `dockrev` 镜像。
- Dockrev 镜像保持向后兼容，可选择性保留 supervisor 二进制以兼容历史部署。

## 行为规格

- `Dockerfile` 新增 artifact-first 的 `runtime-supervisor-prebuilt` target：只 COPY `dist/ci/docker/${TARGETARCH}/dockrev-supervisor`，设置可执行权限，`EXPOSE 50884`，`CMD ["/usr/local/bin/dockrev-supervisor"]`。
- `Release` workflow 在同一版本下构建并推送两个镜像；supervisor 镜像附带 `latest`。
- 部署示例按镜像拆分：supervisor 与 Dockrev 各自使用对应镜像仓库。

## 验收标准

- Given `Release` workflow 触发并产出版本 `X.Y.Z`，When workflow 完成，Then GHCR 上存在 `ghcr.io/ivanli-cn/dockrev:X.Y.Z` 与 `ghcr.io/ivanli-cn/dockrev-supervisor:X.Y.Z`，且 supervisor 镜像同时推送 `:latest`。
- Given 使用 `deploy/docker-compose.yml` 的分镜像示例，When `docker compose up -d`，Then supervisor 容器使用 `dockrev-supervisor` 镜像且无需覆写 `command`，Dockrev 容器使用 `dockrev` 镜像。

## 验证

- 本地：`cargo test -p dockrev-supervisor`。
- 本地：`cargo test -p dockrev-api`。
- CI（`Release`）：增加最小 smoke，至少验证 supervisor 镜像内二进制可执行，且 HTTP 端口可监听/路由返回 401/200 符合预期。

## 参考

- `Dockerfile`
- `.github/workflows/release.yml`
- `deploy/docker-compose.yml`
- `README.md`
- `deploy/README.md`
- `docs/plan/h6dwy:split-images/PLAN.md`（pending delete approval）
