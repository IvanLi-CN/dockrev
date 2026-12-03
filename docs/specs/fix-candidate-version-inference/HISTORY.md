# Dockrev：候选版本号推断（candidate resolved tag） 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 只改展示层与新增可选字段，不改候选生成规则：候选仍是“同 tag digest-only”，避免把展示修复扩大成更新语义变更。
- 降级时必须清空 `candidate.resolvedTag` 而不是保留旧值：陈旧推断比缺失推断更容易误导。
- 无 semver 可推断时回退原始 tag，而不是显示 `?`：保持列表可读性。
- 依赖 digest tags snapshot 的完整性：扫描深度与 registry 超时会让推断不完整，这是可接受的降级面。
- 后续关联：候选展示函数在 `docs/specs/fix-candidate-resolvedtag-display/SPEC.md` 中统一为共享 helper。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
