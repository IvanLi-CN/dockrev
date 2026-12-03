# Dockrev Web：Queue 日志迁移到任务详情页 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 已完成日志到任务详情页的迁移；列表页不再渲染日志，长 token 在详情页容器内可读，PR #58 合入。
- Legacy source: `docs/plan/bgwkw:fix-queue-logs-layout-shift/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- 路由：新增任务详情路由与 App 渲染入口，`/queue/<jobId>` 可直达。
- 页面：Queue 列表页改为“点击进入详情页”；详情页展示 job 元信息 + 日志。
- 样式：日志区域改为等宽字体 + 水平滚动，保留长 token 的可读/可复制；不再造成页面整体横向溢出。
- Storybook：补充长日志 mock scenario 与流程型 story（从列表进入详情页）。
- 回归：test-storybook 覆盖“进入详情页后长日志可见”的场景。
- 里程碑 M1–M5 均已完成（路由、列表页、详情页、Storybook、test-storybook）。
- 验证命令与结果：计划未记录具体命令输出；实现随 PR #58（2026-02-06）合入。

## References

- `./SPEC.md`
- `docs/plan/bgwkw:fix-queue-logs-layout-shift/PLAN.md`
