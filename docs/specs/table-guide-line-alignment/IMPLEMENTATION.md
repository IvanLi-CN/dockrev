# Dockrev Web：表格左侧引导线对齐 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 引导线改为 CSS token + 重复背景渲染，并移除 JS 分段计算（PR #49）；service name 两行 clamp 已落地，Storybook 上的 Playwright 几何/截图验证已完成。
- Legacy source: `docs/plan/9m2ra:table-guide-line-alignment/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- 以 CSS token 驱动引导线渲染，移除 JS 分段 top / height 计算。
- service name 最多两行展示（clamp），行高保持两行内容高度约束。
- 最小 Playwright 验证（Storybook）已完成，覆盖 Overview / Services 对齐检查。
- 计划里程碑三项（CSS token 化 / 两行 clamp / Playwright 验证）均已勾选。
- 表格 token 现状：`web/src/App.css` 的 `.tableGroup` 内定义 `--dockrev-table-row-*` 与 `--dockrev-table-guide-*`。

## References

- `./SPEC.md`
- `docs/plan/9m2ra:table-guide-line-alignment/PLAN.md`
