# 拆分 Dockrev / dockrev-supervisor 镜像 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 已交付：Dockerfile 提供 `runtime-supervisor-prebuilt` target，Release 推送 `dockrev-supervisor:<version>`/`:sha-<sha>`/`:latest` 并逐 tag 校验 digest，deploy compose 与 README 已使用分镜像口径。
- Legacy source: `docs/plan/h6dwy:split-images/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1 已交付：`Dockerfile` 新增 `runtime-supervisor-prebuilt` target（`COPY dist/ci/docker/${TARGETARCH}/dockrev-supervisor`、`chmod 0755`、`EXPOSE 50884`、默认 `CMD`）。
- M2 已交付：`.github/workflows/release.yml` 以 `SUPERVISOR_IMAGE_NAME: dockrev-supervisor` 构建并推送版本 tag、`sha-<sha>` tag 与 `:latest`，推送后逐 tag 校验 digest。
- M3 已交付：`deploy/docker-compose.yml` 的 `supervisor` 服务使用 `dockrev-supervisor` 镜像且不覆写 `command`；`README.md` 列出 supervisor 镜像与 Release 二进制资产。
- 计划声明的验证方式：`cargo test -p dockrev-supervisor`、`cargo test -p dockrev-api`，以及 Release 中对 supervisor 镜像的最小 smoke（二进制可执行、HTTP 端口可监听/路由返回 401/200）。
- 证据口径：计划无 PR 号与 run ID，本文的“已交付”依据当前仓库的 Dockerfile、Release workflow、deploy compose 与 README，而非计划台账。
- 已知权衡：新增镜像仓库带来额外发布与扫描成本；跨 1 个 major 的 supervisor/Dockrev 兼容性属于发布契约约束。

## References

- `./SPEC.md`
- `docs/plan/h6dwy:split-images/PLAN.md`
