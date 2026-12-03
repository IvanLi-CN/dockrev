# Dockrev：更新后本地 Compose Tag 稳定化，消除手动 `docker compose up -d` 回退 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-08: 新建规格，冻结“本地 compose tag 稳定化”目标、边界与验收口径。
- 2026-03-08: 完成普通更新与 supervisor 自升级的本地 tag 对齐、失败回滚与回归测试。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
