# Dockrev：概览页发现异常卡片可读性重构 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-27: 创建规格，冻结“仅重构概览页 discovery 卡片，不改 API / 路由 / 任务语义”的边界。
- 2026-03-27: 完成 discovery 卡片统计区重排、结构化异常列表、长错误次级暴露按钮与元信息摘要。
- 2026-03-27: 新增 Storybook 聚焦场景 `DiscoveryCardReadable` 与 play 断言，覆盖 mixed status 排序和 tooltip 详情暴露。
- 2026-03-27: 验证通过 `bun run --cwd web lint`、`bun run --cwd web build`、`bun run --cwd web test-storybook -- --url http://127.0.0.1:30070/`，并补充 Storybook 视觉证据。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
