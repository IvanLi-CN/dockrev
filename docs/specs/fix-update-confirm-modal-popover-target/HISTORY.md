# Dockrev Web/API：更新确认弹窗气泡层级与目标版本锁定 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 用 z-index 修复层级而不是放弃 body portal：portal 是避开表格/容器裁切与层叠上下文的既有基座，改挂载点会牵动多处布局。
- 锁定 `initialTag` 而不是「首个候选」：异步加载会改变顺序与内容，依赖首个候选等价于允许静默改选。
- 后端 semver-first 而不是前端排序：候选顺序同时影响默认选择与展示，契约应在 API 层统一。
- 明确不改接口返回结构，只改顺序：避免消费方解析成本，同时修正 floating tag 场景的字典序异常。
- 明确不改 UI 结构/文案与更新流程：本次是 bug 修复，不扩大交互范围。
- 风险结论：候选顺序变化可能改变列表展示顺序，但不改变可选性判断与更新逻辑。
- 风险结论：`.versionTagsPopover` 的 `1100` 是对 `.modalOverlay` 的 `1000` 的针对性修复，后续新增 overlay 需同步维护层级，否则遮挡会复发。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
