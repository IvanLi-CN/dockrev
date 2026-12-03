# Dockrev：概览卡片任务列表增强（运行中/排队展示 + 补齐 + 直达详情） 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-03: 创建规格，冻结“任务列表优先展示运行中任务 + 详情直达”的实现边界。
- 2026-03-03: 完成 `web/src/pages/overviewJobsCard.ts` 选择器与 `OverviewPage` 接入；新增概览卡片任务列表样式与状态标记，点击任务可跳转详情页。
- 2026-03-03: 新增 `web/tests/overviewJobsCard.test.ts`，覆盖任务优先级、补齐、上限、空数据、同时间戳稳定排序；新增 Storybook 概览卡片场景（in-flight 堆积 / mixed fallback / empty）。
- 2026-03-03: 验证通过 `bun test --cwd web`、`bun run --cwd web lint`、`bun run --cwd web build`、`DOCKREV_TEST_STORYBOOK_PORT=50999 bun run --cwd web test-storybook`；review-loop 无阻断项。
- 2026-03-03: 根据评审反馈将任务行改为单行列表样式（移除条目卡片化），保留状态色标、点击跳转与排序/补齐逻辑。
- 2026-03-03: 优化单行列表排版：减少胶囊数量，改为“状态 + 任务标题 + 紧凑元信息”三段式，并对长文本做单行截断，提升扫描效率与整洁度。
- 2026-03-03: 补充视觉证据截图（Storybook iframe）：`docs/specs/overview-card-job-list/assets/overview-jobs-list-compact.png`。
- 2026-03-03: 调整任务列表数量规则为“5/10 动态上限”（按终止/未终止划分），并移除概览卡片“最近任务”展示行；补充 Overview 任务列表 SSE 订阅，确保状态变更可实时反映。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
