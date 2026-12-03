# Dockrev：版本推测任务内进度修复 + running/queued 标签语义区分 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-02-28: 创建规格并冻结任务内进度口径与 running/queued 标签语义。
- 2026-02-28: 完成后端扫描进度实时回写（任务内进度 + 仓库总数参考文案）、全站 running/queued Pill 语义分离（running=info+呼吸，queued=warn），并通过 `cargo test -p dockrev-api`、`bun run --cwd web lint`、`bun run --cwd web build`、`bun run --cwd web build-storybook`、`bun run --cwd web test-storybook` 验证。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
