# Dockrev：任务类型/作用域标签间距修复 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-05: 创建规格，冻结“仅修复标签间距，不改映射与配色”的实现边界。
- 2026-03-05: 将 `JobDetailPage` 的 type/scope 标签改为复用统一 `jobReadableTagGroup` 容器，修复标签贴边。
- 2026-03-05: `QueuePage` 对齐同一容器类名；`App.css` 固化共享容器 `gap: 6px`，统一全站标签间距基线。
- 2026-03-05: 通过 `bun run --cwd web lint`、`bun run --cwd web build`、`bun run --cwd web storybook:screenshots` 验证。
- 2026-03-05: 补充 PR 可视证据截图至 `assets/`，用于 PR 正文渲染复核。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
