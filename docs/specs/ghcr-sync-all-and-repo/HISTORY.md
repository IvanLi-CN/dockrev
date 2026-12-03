# Dockrev：GHCR 状态同步（全量 + 单仓库）与队列并发可视 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-03：补充 sync-all/sync-repo 业务错误映射（400/404/409）与负向测试。
- 2026-03-03：补充删除进行中同步拦截与 worker 级 repo 串行锁，避免 unregister 与 sync 并发竞态。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
