# Dockrev：新版本通知事件驱动收敛 + 显式版本结果兜底 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-12：创建规格，冻结“通知事件驱动收敛 + OCI explicit version fallback”边界与验收口径。
- 2026-03-12：完成 snapshot worker 事件等待原语、`new_version_discovered` barrier settle、共享 OCI version 规整 helper、通知 explicit version fallback 与相关回归测试/文档更新。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
