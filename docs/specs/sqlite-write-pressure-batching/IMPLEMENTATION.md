# Dockrev：SQLite 写入压力与批量持久化 实现状态

> 当前有效规范仍以 `./SPEC.md` 为准；这里记录实现覆盖、交付进度与 rollout 相关事实，避免这些细节散落到 PR / Git 历史里。

## Current Status

- Implementation: 未开始
- Lifecycle: active
- Catalog note: 文档先于实现；代码变更尚未落地。

## Implementation Coverage

- Requirement coverage: `REQ-SWB-001` 至 `REQ-SWB-007` 均未开始。
- Verification commands: 待实现后补充 claim 回归、progress 原子性、PRAGMA 与 checkpoint 验证命令。
- Rollout facts: 当前无 rollout；本次先完成需求、契约与 ADR。

## Coverage / rollout summary

- 101 只读诊断已确认单连接排队、空轮询、progress 双写与 WAL 高水位是主要写入压力来源。
- 本次只修订文档，不包含代码、迁移或运行时配置变更。

## Remaining Gaps

- 待实现：claim 预检查、空闲轮询周期、progress 单事务、PRAGMA 与 checkpoint 维护。
- 待补充：实现后的 101 只读对比指标与发布验证。

## Related Changes

- None

## References

- `./SPEC.md`
- `./HISTORY.md`
- `./contracts/db.md`
