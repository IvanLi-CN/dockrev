# Dockrev API：resolvedTag 推测兼容 runtime platform digest 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 不再假设 runtime digest 一定是 index digest：线上两种口径都出现过，匹配必须对二者都成立。
- 选择“双 digest 同时暴露 + 任一相等即匹配”，而非再次切换单一口径：单一口径会在另一环境下退化，双口径覆盖率更高。
- 不改变降级策略（多 digest 不推测）：宁可缺省也不误导。
- no-update fast-path 与 resolvedTag 推断共用等价判定：避免同一服务出现“能推测版本但误报有更新”的不一致。
- 替代关系：本规范取代了 `docs/specs/fix-resolvedtag-multiarch-digest/SPEC.md` 中“仅以 index digest 匹配”的合同；其数据源后来由 `docs/specs/version-inference-convergence/SPEC.md` 收敛。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
