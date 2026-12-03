# Dockrev：移除侧栏 Compose 区块并迁移到服务详情页 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-02-27: 创建规格，冻结范围、接口影响与验收标准。
- 2026-02-27: 完成实现；侧栏移除 Compose/path/profile，服务详情页新增 Compose 信息块（type/composeFiles/envFile）。
- 2026-02-27: 前端验证通过 `lint/build/build-storybook/test-storybook`。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
