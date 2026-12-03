# Dockrev：概览发现异常详情改为点击弹窗并消除双 tooltip 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-04-05: 创建规格，冻结“概览 discovery 长错误详情改为点击 dialog + 支持复制”的范围与验收口径。
- 2026-04-05: 完成 shared `Dialog` primitive、概览页 discovery 详情弹窗、复制反馈、Storybook play 回归与视觉证据。
- 2026-04-05: 补充摘要截断但无 `fullError` 场景的 title fallback 契约，并在 Storybook play 中加回归断言。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
