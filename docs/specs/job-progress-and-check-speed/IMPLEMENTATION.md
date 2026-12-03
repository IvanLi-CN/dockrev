# Dockrev：`check all` 提速 + 任务进度可观测性统一 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 统一 `progress` 模型与 SSE `job_progress` 已落地，`check all` 有界并发 + 节流写入，Queue/JobDetail 均展示进度并兼容历史任务；后端测试与前端 build/lint 通过。
- Legacy source: `docs/plan/yd6wp:job-progress-and-check-speed/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1 完成：后端统一 progress 模型（list/get + SSE `job_progress`）。
- M2 完成：`check all` 并发化与进度/日志节流，目标为同等基线下 2-4x 提速。
- M3 完成：`runtime_scan` / `update` 进度对齐。
- M4 完成：前端 Queue/JobDetail 进度展示与无 progress 历史任务的兼容回退。
- M5 完成：自动化验证与 PR 交付（PR #81，2026-02-22）。
- 验证命令：`cargo test -p dockrev-api`、`bun run --cwd web build`、`bun run --cwd web lint`。

## References

- `./SPEC.md`
- `docs/plan/yd6wp:job-progress-and-check-speed/PLAN.md`
