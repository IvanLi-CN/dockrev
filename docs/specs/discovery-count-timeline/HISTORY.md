# Dockrev：发现次数气泡改为版本时间线 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-21: 新建规格，冻结 discovery timeline lazy API、排序锚点、运行时间真相源与快车道 PR-ready 交付范围。
- 2026-03-21: 实现 discovery timeline lazy API、runtime startedAt 持久化、共享时间线气泡与 storybook/mock 回归。
- 2026-03-22: 修正 Storybook mock 时间线数据，补充裁剪后的完工截图，并将视觉证据写回规格。
- 2026-03-22: 同步 discovery count 的 alias 去重口径；重复暴露同一 unresolved alias 的历史只保留一条时间线候选，恢复时间线与 `发现次数` 的数量一致性。
- 2026-03-22: 根据 fresh review fix，对齐 live candidate 的 alias identity fallback，避免 unresolved 当前候选与同名历史候选在时间线里重复并列。
- 2026-03-29: 将 `StatusRemark` 的 discovery trigger 收紧为不参与排版的紧凑数字 badge，聚合预览继续保留 inline pill，并补回真实服务行布局的 Storybook 视觉证据。
- 2026-03-31: 修复紧凑 discovery badge 锚点回归；badge 重新贴靠状态文案右上角，补齐组件/页面 Storybook 断言，并刷新 owner-facing 视觉证据。
- 2026-04-10: 回滚 GitHub Releases 抽屉引入的双 trigger 回归；恢复 discovery count 单一可见标记，并明确时间线仍是 badge/pill 的唯一直接入口。
- 2026-04-10: 刷新 `StatusRemark` / `ServicesPage` / 聚合预览的 Storybook 视觉证据，确认单 trigger 回归后的布局与时间线交互已收口。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
