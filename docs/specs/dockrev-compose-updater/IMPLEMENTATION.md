# Dockrev：Docker/Compose 更新管理器 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: M1–M7（契约/数据模型、registry 扫描与 arch 提示、更新执行与 digest 回滚、mockup 对齐的 Web UI、备份与清理、通知与 Web Push、部署手册）均已交付并通过计划内验收口径。
- Legacy source: `docs/plan/0001:dockrev-compose-updater/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1 数据模型与契约冻结（contracts + db schema + API 列表）已完成。
- M2 registry tag 扫描 + manifest 解析 + arch 匹配提示 + ignore 生效已完成。
- M3 更新执行：compose pull/up + healthcheck 等待 + digest 回滚闭环已完成。
- M4 Web UI：Stacks/Ignores/Jobs/Settings + `/api` 代理 + 基本交互闭环；2026-01-19 计划状态曾回滚为“部分完成”，随后按 mockups 对齐 Service Detail / System Settings 并通过验收，并重构为 mockups 风格的应用壳与页面结构（概览/更新队列/服务/系统设置/服务详情）。
- M5 更新前备份：size probe + 阈值跳过/force + 产物落盘 + 清理调度已完成。
- M6 通知与 Web Push：配置落库脱敏 + `/api/notifications/test` + SW 订阅/退订 + job 完成触发已完成。
- M7 部署文档与最小生产运行手册已完成。
- Jobs 审计字段补齐（createdBy/reason/summary 等）；webhook trigger 实际执行 check/update 并补测试。
- 验证门槛（计划口径）：Rust `cargo fmt`、`cargo clippy -D warnings`、`cargo test`；Web `npm run lint`、`tsc`、`vite build`。
- 已知边界（设计取舍，非缺陷）：无 healthcheck 的容器仅记录 digest 与告警、不自动回滚；自动发现 compose 文件、非结构化版本规则与镜像签名均不在本计划范围。

## References

- `./SPEC.md`
- `docs/plan/0001:dockrev-compose-updater/PLAN.md`
- Retained legacy assets (not copied into this directory):
  - `docs/plan/0001:dockrev-compose-updater/contracts/README.md`
  - `docs/plan/0001:dockrev-compose-updater/contracts/http-apis.md`
  - `docs/plan/0001:dockrev-compose-updater/contracts/events.md`
  - `docs/plan/0001:dockrev-compose-updater/contracts/db.md`
  - `docs/plan/0001:dockrev-compose-updater/contracts/file-formats.md`
  - `docs/plan/0001:dockrev-compose-updater/contracts/cli.md`
  - `docs/plan/0001:dockrev-compose-updater/ui/daisyui-theme.md`
  - `docs/plan/0001:dockrev-compose-updater/ui/preview.html`
  - `docs/plan/0001:dockrev-compose-updater/ui/dashboard.svg`
  - `docs/plan/0001:dockrev-compose-updater/ui/dashboard-light.svg`
  - `docs/plan/0001:dockrev-compose-updater/ui/service-detail.svg`
  - `docs/plan/0001:dockrev-compose-updater/ui/service-detail-light.svg`
  - `docs/plan/0001:dockrev-compose-updater/ui/system-settings.svg`
  - `docs/plan/0001:dockrev-compose-updater/ui/system-settings-light.svg`
  - `docs/plan/0001:dockrev-compose-updater/ui/compose-icon-options.svg`
  - `docs/plan/0001:dockrev-compose-updater/ui/renders/`（dashboard / service-detail / system-settings 的 dark/light PNG）
