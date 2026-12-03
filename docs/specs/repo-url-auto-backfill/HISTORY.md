# Dockrev：repoUrl 自动回填与历史空值修复 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-26: 创建 follow-up spec，冻结自动回填、显式清空禁用与 jobs 可观测性口径。
- 2026-03-26: 完成 `repo_url_auto_disabled` 持久化、`repo_link_backfill` 后台任务、startup/discovery 自动排队，以及前端 jobs/详情页文案对齐；本地 Rust/Web/Storybook 回归通过。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
