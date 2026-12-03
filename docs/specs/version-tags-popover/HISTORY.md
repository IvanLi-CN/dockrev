# Dockrev Web：版本候选 tags 气泡 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 「所有标签」定义为 Dockrev 可见候选集合内的同 digest tags，而不是 registry 全量：candidates 存在数量上限，重型「按 digest 反查全量 tag」接口被明确否决，待观测后再评估成本与缓存策略。
- 气泡 portal 到 `document.body`：列表容器存在裁切，能稳定显示比在行内布局更重要。
- 保留 hover 打开 + click 固定 + `ESC`/点空白关闭的组合：单一 click-only 会降低列表浏览时的可发现性。
- 触发区最初覆盖整格空白（造成误触），后续由 `tag-popover-trigger-text-only` 收窄，但数据加载、聚合与关闭逻辑不变。
- 降级优先展示 `candidateTag`：宁可少几条 tag，也不能让气泡在 digest 缺失或接口失败时变成空白。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
