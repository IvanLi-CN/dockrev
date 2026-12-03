# CI/CD：修复 GHCR 镜像 `dockrev` 主程序不可执行 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 已达成交付目标；`runtime-prebuilt` 强制 `dockrev*` 可执行、Release push 前补齐/校验 exec bit，并加入 amd64 镜像阻断性 smoke test。
- Legacy source: `docs/plan/kcxtp:fix-image-exec-permission/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1：`Dockerfile` 的 `runtime-prebuilt` 对复制的 `dockrev` 与 `dockrev-supervisor` 强制 `chmod 0755`。
- M2：`Release` 的 `publish` job 在 stage prebuilt binaries 时对 `dockrev*` 执行 `chmod +x`。
- M3：新增 amd64 镜像阻断性 smoke test（构建并运行镜像验证二进制可执行），作为 push 前门槛。
- M4：补齐“镜像可直接运行”的文档口径与已修复版本范围（`0.3.5+`），提示后续可移除生产侧 workaround。
- 里程碑 M1–M4 均已完成；变更记录日期 2026-01-28（M1–M3）与 2026-01-31（M4）。
- 验证：计划要求镜像内两二进制均具备执行位、默认 `CMD` 启动不再 `permission denied`、不可执行时发布流程阻断；计划未记录具体命令输出。

## References

- `./SPEC.md`
- `docs/plan/kcxtp:fix-image-exec-permission/PLAN.md`
