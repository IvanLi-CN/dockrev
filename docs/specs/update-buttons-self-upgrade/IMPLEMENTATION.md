# Dockrev Web：一键执行更新（service/stack/all）与自我升级策略 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Implementation: M1–M4 已交付：三类 apply 入口、supervisor 自我升级页面与状态 API、回滚与恢复路径、Storybook 交互覆盖与文档同步。
- Legacy source: `docs/plan/0012:update-buttons-self-upgrade/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1 已勾选：Web UI 增加 all/stack/service 的 apply 更新入口（确认、busy、错误提示、队列引导）。
- M2 已勾选：Web UI 增加自我升级页面与 Dockrev 服务跳转入口。
- M3 已勾选：supervisor 落地自我升级执行、状态 API、状态持久化与恢复、失败回滚。
- M4 已勾选：Storybook stories 与 test-storybook 覆盖新增入口（含请求参数断言），README/deploy 同步。
- 2026-01-25 起的修复序列（XSS 转义、绝对 URL mock 兼容、`/supervisor` 重定向、compose service 消歧、health/version 端口推断、后台任务异常落盘 failed、rollback 不误报成功、health 探测需鉴权、`POST /api/updates` 改为后台执行）已随计划落地。
- 验证方式：`cargo test -p dockrev-api`、web lint/build、`bun run test-storybook`、supervisor 单测/集成测试；计划未记录具体 run ID。
- 后续演进：聚合更新对 Dockrev 自身的自升级保护见 `docs/specs/dockrev-aggregate-self-upgrade-guard/SPEC.md`；单服务更新必须显式 `targetTag`/`targetDigest` 见 `docs/specs/explicit-update-tag-contract/SPEC.md`。
- 遗留资产：`docs/plan/0012:update-buttons-self-upgrade/contracts/` 与 `ui/` 保留在遗留目录，未复制。

## References

- `./SPEC.md`
- `docs/plan/0012:update-buttons-self-upgrade/PLAN.md`
