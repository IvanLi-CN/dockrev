# Dockrev Web：候选版本展示统一优先使用 resolvedTag 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 选择共享 helper 而不是逐页修复：历史重复实现是分叉根因，集中一处才能长期保持一致。
- 回退规则定为“缺失或非 semver 回退 raw tag”：避免把不可解释的推断值当成版本展示。
- 前端不触碰后端契约与 `VersionTagsPopover` 查询参数：展示层修复不应改变数据语义。
- 代价：semver 判定规则变化时需要同步修改 helper 与单测，属可接受耦合。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
