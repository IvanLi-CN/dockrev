# Dockrev 部署检查清单页（运维功能完整性判定）实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 只读部署检查报告 API、deploy welcome 偏好持久化、独立部署检查页与自动跳转/设置页入口已交付，PR #87 CI 绿灯。
- Legacy source: `docs/plan/pgbb2:deploy-checklist-ops-preflight/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1 已完成：后端只读能力判定接口（`GET /api/deploy-check/report`）与 deploy welcome 偏好持久化（`GET/PUT /api/deploy-welcome`）。
- M2 已完成：独立部署检查页，含首页自动跳转（受偏好控制）、设置页入口与 checklist UI。
- M3 已完成：自动化验证并输出 PR 交付。
- 计划列出的验证命令：`cargo test -p dockrev-api`、`bun run --cwd web build`。
- 交付事实：PR #87；CI 绿灯，计划收口为已完成。
- 报告保持零副作用：不新增 `jobs/job_logs` 数据；未启用的可选功能为 `na` + `required=false`。

## References

- `./SPEC.md`
- `docs/plan/pgbb2:deploy-checklist-ops-preflight/PLAN.md`
