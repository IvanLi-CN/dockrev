# Dockrev：版本异常标记 + 自动路径跳过 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-02-28: 新建规格并冻结口径（严格 semver 降级异常 + 自动路径跳过）。
- 2026-02-28: 完成 M1/M2/M3/M4 并通过测试矩阵。
- 2026-03-01: 同步 `docs/specs/README.md` 索引条目与状态。
- 2026-03-29: 收紧“可比较 semver”口径：保留 `rc/beta/pre/preview` 等有序 prerelease 比较，但不再把 opaque hash-like prerelease 误判成版本降级。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
