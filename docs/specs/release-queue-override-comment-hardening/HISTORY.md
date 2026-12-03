# Dockrev：Release Queue Override 收口硬化 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-30: 创建 follow-up spec，冻结“release-infra PR 不得进入发布队列 + frozen mislabel target 走 skip override”两件事的实施口径。
- source-PR release comment 子合同已废止；label gate、override ledger 与 workflow admin path 继续有效。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
