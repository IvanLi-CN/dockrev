# Dockrev：digest-only 镜像引用解析与 Discovery 临时 override 回退 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-21: 新建规格，冻结 digest-only 镜像引用修复与 single-variant discovery fallback 的行为边界。
- 2026-03-21: 完成解析器、discovery fallback、回归测试与 docs-site 文档同步。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
