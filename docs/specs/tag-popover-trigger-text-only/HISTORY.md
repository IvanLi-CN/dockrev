# Dockrev Web：版本 tags 气泡触发区域仅文本生效 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 选择收窄命中盒而非改变交互模型：误触来自空白区域的 hover 判定，hover 打开本身仍是列表浏览的主要发现路径。
- 明确不调 hover 关闭延迟：延迟只影响离开后的收起节奏，无法解决空白误触。
- 明确不改为纯 click：会以可发现性换取零误触，代价过大。
- 接受命中区域变小的可达性损失，并用 click 固定作为补充触发路径。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
