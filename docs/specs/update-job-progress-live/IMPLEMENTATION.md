# Dockrev：Update Job 进度从“0→100 跳变”改为持续可观测 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: update job 已改为服务级阶段进度（pull/up/health/complete），runner 支持流式 pull 进度解析并自动降级，Queue/JobDetail 使用 indeterminate 兜底；自动化验证通过。
- Legacy source: `docs/plan/6uedm:update-job-progress-live/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1 完成：update job 服务级进度模型落地（后端），单 stack 多 service 场景不再长期 0%。
- M2 完成：runner 流式执行 + pull 进度增强（best-effort，不支持时回退阶段进度）。
- M3 完成：Queue/JobDetail 展示策略对齐（running + percent=0 持续刷新时 indeterminate）。
- M4 完成：自动化验证与 PR 交付（PR #84，2026-02-22）。
- 验证命令：`cargo test -p dockrev-api updater`、`cargo test -p dockrev-api api::tests::check_job_exposes_progress_in_detail_and_list`、`bun run --cwd web build`。

## References

- `./SPEC.md`
- `docs/plan/6uedm:update-job-progress-live/PLAN.md`
