# Dockrev：修复 Update Job 失败误报成功 + 幂等步骤重试 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-01: 新建规格，冻结“幂等步骤重试耗尽 => failed”语义。
- 2026-03-01: 完成后端实现、测试补齐与验证闭环。
- 2026-03-02: `scope=service` 语义由 `service-update-explicit-target-tag` 收紧为“显式 targetTag + 禁止版本号反推 tag”；本规格中 semver pull 阻断语义继续适用于非 service scope。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
