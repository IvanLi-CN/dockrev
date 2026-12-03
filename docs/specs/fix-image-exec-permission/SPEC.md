# CI/CD：修复 GHCR 镜像 `dockrev` 主程序不可执行

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 发布到 GHCR 的单镜像 `ghcr.io/ivanli-cn/dockrev:<tag>` 中，`/usr/local/bin/dockrev` 缺少可执行位（`+x`），容器按默认 `CMD ["/usr/local/bin/dockrev"]` 启动时报 `permission denied`。
- 生产环境曾使用临时 workaround（在 compose 中 `cp && chmod +x && exec`）维持可用，但增加了部署复杂度与重建风险。

## 目标 / 非目标

### Goals

- 发布的镜像可直接运行：默认 `CMD` 启动不再出现 `permission denied`。
- 镜像内 `/usr/local/bin/dockrev` 与 `/usr/local/bin/dockrev-supervisor` 具备可执行位（例如 `0755`）。
- 在发布/构建阶段增加阻断性校验，避免错误镜像被 push 到 GHCR。

### Non-goals

- 不重构 Dockrev 的业务逻辑、API、UI。
- 不在本计划内修改生产侧 compose（workaround 的移除属于后续运维变更）。
- 不引入“运行时修权限”的方案（镜像应自洽）。

## 范围（Scope）

### In scope

- 修复镜像打包逻辑：确保 `runtime-prebuilt` 目标生成的镜像中 `dockrev*` 可执行（`Dockerfile` 将 `dist/ci/docker/${TARGETARCH}/dockrev*` COPY 到 `/usr/local/bin/`）。
- 修复发布流程：`Release` workflow 的 `publish` job 在 `actions/download-artifact` 后、docker build/push 前保证/校验 `dist/ci/docker/*/dockrev*` 的可执行位。
- 增加 CI 阻断性检查（smoke/权限校验），在 push 前能验证镜像可运行。

### Out of scope

- 改变镜像的对外交付方式（仍保持单镜像 `ghcr.io/ivanli-cn/dockrev`）。
- 改变默认端口、健康检查路径、鉴权策略等运行约定。

## 需求（Requirements）

### MUST

- GHCR 镜像内 `/usr/local/bin/dockrev` 为可执行文件（具备 `+x`）。
- 默认 `CMD ["/usr/local/bin/dockrev"]` 启动容器成功（不再 `permission denied`）。
- Release 发布流水线在 push 前增加阻断性检查：若镜像内二进制不可执行则失败并禁止 push。

## 行为规格

- 运行契约：镜像保留 `CMD ["/usr/local/bin/dockrev"]`，不强制改为 `ENTRYPOINT`。
- 打包：`Dockerfile` 的 `runtime-prebuilt` 对复制的 `dockrev` 与 `dockrev-supervisor` 强制 `chmod 0755`。
- 发布门禁（双保险）：
  - 快速卫兵：对下载后的 `dist/ci/docker/*/dockrev*` 执行 `chmod +x` 并 `test -x`（阻断）。
  - 真实门槛：在 GHCR push 前构建并运行镜像做阻断性 smoke test（至少 `linux/amd64`）。
- 多架构发布保持 `linux/amd64,linux/arm64`，不依赖宿主机/运行时额外 chmod。

## 验收标准

- Given 拉取 `ghcr.io/ivanli-cn/dockrev:<tag>`
  When 查看镜像内文件权限
  Then `/usr/local/bin/dockrev` 与 `/usr/local/bin/dockrev-supervisor` 均具备可执行位（例如 `0755`）。
- Given 拉取同一镜像
  When 以默认 `CMD` 启动容器
  Then 不出现 `exec: "/usr/local/bin/dockrev": permission denied`。
- Given 触发一次 `Release` workflow 的发布路径（`should_release=true`）
  When 执行到 GHCR push 前的检查步骤
  Then 若镜像内二进制不可执行则 workflow 失败且不 push；可执行则继续 push。
- Given 生产侧仍保留 workaround
  When 替换为修复后的镜像版本
  Then 即便移除 workaround，也能直接启动（运维侧移除属于后续变更执行）。

## 验证

- 发布前阻断性 smoke test 至少覆盖：
  - `docker run --rm <image> /usr/local/bin/dockrev --version`（或等价的最小可执行验证）。
  - `docker run --rm <image> /usr/local/bin/dockrev-supervisor --version`（若该二进制提供版本输出；否则只做 `test -x` 校验）。
- 质量门槛：`web` 的 typecheck/build 至少通过一项（以仓库已有脚本为准）。保持多架构发布不回退。
- 文档：说明镜像可直接运行的约定，记录已修复版本范围（`0.3.5+`）。

## 参考

- `Dockerfile`
- `.github/workflows/release.yml`
- `.github/workflows/ci-pr.yml`
- `.github/scripts/smoke-test.sh`
- `README.md`
- `deploy/README.md`
- `docs/plan/kcxtp:fix-image-exec-permission/contracts/file-formats.md`
- `docs/plan/kcxtp:fix-image-exec-permission/PLAN.md`（pending delete approval）
