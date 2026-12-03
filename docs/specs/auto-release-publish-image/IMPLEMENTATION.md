# 自动发布与 GHCR 镜像同步发布 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: superseded
- Implementation: `release.yml` 已收敛为仅 `workflow_run` 触发，并实现“先推镜像后建 Release”的失败语义；该自动发布链路后来被 target-only 手动发布取代。
- Legacy source: `docs/plan/0004:auto-release-publish-image/PLAN.md`（pending delete approval）
- Successor: `docs/specs/release-channel-promotion/SPEC.md`

## Coverage / rollout summary

- M1 已勾选：移除 `release: published` 触发路径，只保留 `workflow_run` 自动发布。
- M2 已勾选：调整发布顺序为先 build+push GHCR 镜像，再创建/更新 GitHub Release + 上传 assets。
- M3 已勾选：明确失败语义与错误输出（镜像失败不创建 Release；Release/asset 失败不清理镜像但 workflow 必须失败）。
- M4 已勾选：PR 阶段保留 docker build 校验（不 push）。
- M5 已勾选：`README.md` 补充镜像 tags 与发布触发说明（仅 `workflow_run`）。
- 历史事实：`release: published` 路径已不存在；镜像 push 是 Release 侧变更的前置条件；已推送镜像在 Release 失败时保留、不回滚。
- 后续替换：当前 `Release` 由手动 `target` 输入触发，并要求身份绑定 bundle、artifact SHA-256 与 `release-images.json` 摘要记录；`workflow_run` 自动发版契约不再有效。
- 已知缺口：本计划未记录 PR 号或 run ID。

## References

- `./SPEC.md`
- `docs/plan/0004:auto-release-publish-image/PLAN.md`
