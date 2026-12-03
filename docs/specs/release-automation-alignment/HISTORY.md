# CI/CD 发布对齐：单镜像、Release Assets 与嵌入式 Web 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 发布渠道冻结为 GHCR + GitHub Release，且 Release 必须附带二进制产物；不引入其他分发渠道。
- Docker 产物冻结为单镜像 `ghcr.io/ivanli-cn/dockrev`，拒绝 `dockrev-api`/`dockrev-web` 双镜像，以降低部署与发布复杂度。
- 触发策略冻结为仅 `workflow_run`（`CI (main)` 成功后发布），移除 `release: published`，避免出现手动/兜底发布导致口径分叉（由后续计划 `0004` 完成）。
- Release assets 冻结为 `linux/amd64` + `linux/arm64` 的 `gnu` 与 `musl` 四套产物，二进制名固定 `dockrev`，以降低发行版兼容风险。
- 镜像运行时冻结为 `alpine:3.20`，并从 `docker:29-cli` 拷贝 `docker` CLI 与 `docker compose` 插件，避免自行安装带来的版本漂移。
- 已拒绝的方案：`v` 前缀版本 tag、多镜像发布、运行时挂载 Web 静态目录、额外发布平台。
- 已知约束：实现前仓库仅有 `deploy/Dockerfile.*` 且 workflow 的 `PLATFORMS` 仅为 `linux/amd64`；单镜像要求也需要为 `deploy/docker-compose.yml` 的 API+Nginx 双服务形态提供替代说明。
- 后续替换事实：PR 意图标签发布身份与 target-only 手动发布最终取代了本计划的 `workflow_run` 自动发版契约；单镜像、assets 与嵌入式 Web 的产物形态仍作为历史基线。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
