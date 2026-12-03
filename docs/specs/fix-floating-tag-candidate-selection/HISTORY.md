# Dockrev API：floating tag 候选选择避免版本倒挂（latest → semver） 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 选择“版本排序优先、字典序仅兜底”而不是彻底移除字典序：保留非数字 tag 集合的既有行为，最小化改动面。
- 拒绝把 `current_tag` 不可解析当作“无候选”：floating tag（`latest`）是主要使用场景，必须有合理的候选来源。
- 不变更 UI 与 API schema：问题在候选值本身，修数据比修展示更根本。
- 替代事实：该方向最终被更强的产品口径取代——`docs/specs/same-tag-digest-only-updates/SPEC.md` 明确不支持跨 tag 更新，跨 tag 候选选择（含本计划的版本排序兜底）整体移除；字典序兜底不再存在。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
