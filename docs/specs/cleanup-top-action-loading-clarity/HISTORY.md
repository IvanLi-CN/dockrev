# Dockrev：Cleanup 顶部按钮 loading 态去重与语义收口 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-04-11：创建 follow-up spec，聚焦 Cleanup 顶部 `全部 / 重扫` 在 scanning / applying 期间的 loading affordance 收口。
- 2026-04-11：完成 Cleanup 顶部动作文案与 busy affordance 收口：扫描中改为 `等待扫描 / 扫描中… / 重扫中…`，apply 中改为 `清理中…`，并补齐 Storybook `ScanningState` / `RescanningState` / `ApplyingAllState` 回归与视觉证据。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
