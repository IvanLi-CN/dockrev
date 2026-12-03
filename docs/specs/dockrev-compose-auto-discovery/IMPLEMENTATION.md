# Dockrev Compose 项目自动发现（Auto-Discovery）实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: discovery scan 与周期任务、归档/恢复 API、`POST /api/stacks` 移除、Web 发现/归档视图及部署与配置文档更新均已交付；计划未记录具体测试运行结果。
- Legacy source: `docs/plan/0007:dockrev-compose-auto-discovery/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- 已交付 discovery scan + 周期任务；归档/恢复（discovered project、stack、service）API；`POST /api/stacks` 禁用；Web UI 发现/归档视图。
- 已交付 `config_files` 解析与规范化、注册前 fail-closed 校验、missing 判定与重启自动归档。
- 计划列出的验证门槛：`cargo fmt`、`cargo clippy -D warnings`、`cargo test`，以及 Web 既有 lint/typecheck/build 口径（计划未记录运行结果）。
- 计划无里程碑清单；无已知未交付项，契约资产保留在 legacy 目录：`contracts/http-apis.md`、`contracts/config.md`、`contracts/db.md` 与 `ui/*.svg`、`ui/preview.html`（未复制）。
- 破坏性变更提示：移除手动注册并清理历史 stack-bound 数据属于迁移期变更，需在发布说明与日志中可见。

## References

- `./SPEC.md`
- `docs/plan/0007:dockrev-compose-auto-discovery/PLAN.md`
