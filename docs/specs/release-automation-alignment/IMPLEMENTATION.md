# CI/CD 发布对齐：单镜像、Release Assets 与嵌入式 Web 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: superseded
- Implementation: 单镜像 `dockrev`、嵌入式 Web、`/api/version`、`workflow_run` 自动 tag/Release 与 GHCR 发布已交付；该发布链路随后被 PR 标签身份与 target-only 手动发布取代。
- Legacy source: `docs/plan/0003:release-automation-alignment/PLAN.md`（pending delete approval）
- Successor: `docs/specs/release-channel-promotion/SPEC.md`

## Coverage / rollout summary

- 里程碑全部勾选：单镜像与嵌入式 Web（内嵌 web assets，新增 `GET /api/version`，保留 `/api/health`）。
- 里程碑全部勾选：PR 阶段可构建单镜像（不 push），并通过 smoke test（启动 → `/api/health` → `/`）。
- 里程碑全部勾选：`main` 自动发布 tag + GitHub Release（幂等）+ Release assets（linux/amd64 + linux/arm64，gnu+musl）。
- 里程碑全部勾选：GHCR 自动发布单镜像 `ghcr.io/ivanli-cn/dockrev`（含 `<semver>` 与 `latest`，并写入版本元数据）。
- 里程碑全部勾选：文档同步 `README.md` / `deploy/README.md`。
- 历史事实：计划 `0004` 移除了 `release: published` 触发路径，改为仅 `workflow_run`，并调整为“先推镜像后建 Release”。
- 后续替换：`workflow_run` 触发与自动 patch 版本递增不再有效；当前发布契约见 `docs/specs/release-channel-promotion/SPEC.md`。
- 已知缺口：本计划未记录 PR 号、run ID 或端到端验收日志。

## References

- `./SPEC.md`
- `docs/plan/0003:release-automation-alignment/PLAN.md`
