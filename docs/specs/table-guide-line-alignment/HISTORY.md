# Dockrev Web：表格左侧引导线对齐 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 以 CSS token + 可重复背景替代 JS 逐行测量：逐行 DOM 测量在虚拟化列表和长文本下成本高且脆弱，样式驱动可自动跟随行高。
- 明确否决运行时 DOM 逐行测量并实时重算：会引入布局抖动，并与「两行高度」的固定行高约束冲突。
- 保留固定行高约束而非让行高自适应文本：分组结构与引导线对齐都依赖可预测的行高。
- 明确不引入全量 screenshot diff gating：只用 Storybook 上的 Playwright 截图/几何断言，避免维护成本失控。
- 风险结论：行高实际由多个子组件的 padding / line-height 组合而成，必须收敛为单点 token 并被多条 CSS 规则复用，否则仍会漂移。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
