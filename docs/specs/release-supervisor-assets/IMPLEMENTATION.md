# CI/CD：GitHub Release 追加发布 dockrev-supervisor 二进制包 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 已在 Release workflow 中追加 8 个 `dockrev-supervisor_*` assets（含 `*.tar.gz.sha256`）并加入打包后自校验，`README.md` 交付物口径同步更新（2026-01-26）。
- Legacy source: `docs/plan/0013:release-supervisor-assets/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1：在 `release.yml` 中打包并上传 `dockrev-supervisor_*`（含 `*.tar.gz.sha256`）。
- M2：为新增 assets 增加 workflow 内自校验（打包后校验 + sha256 校验）。
- M3：更新 `README.md` 的发布物说明并与实现对齐。
- 交付矩阵：`linux` × `amd64/arm64` × `gnu/musl`，与 `dockrev_*` 一致；原有 8 个 `dockrev_*` assets 保持不变。
- 镜像维度未回退：GHCR 单镜像仍包含 `/usr/local/bin/dockrev` 与 `/usr/local/bin/dockrev-supervisor`。
- 失败行为：镜像 push 成功但 Release upload 失败时 workflow 按现有策略失败并给出重试指引，不自动回滚镜像。
- 幂等性：Re-run jobs 可重复产出一致 assets。

## References

- `./SPEC.md`
- `docs/plan/0013:release-supervisor-assets/PLAN.md`
