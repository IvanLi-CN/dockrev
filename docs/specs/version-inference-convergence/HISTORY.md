# Dockrev：版本推测收敛（digest snapshot 单数据源，功能不减） 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-02-26: 创建并冻结规格，明确并行/派发/缓存契约与兼容 API。
- 2026-02-26: 完成后端数据源收敛到 digest snapshot，移除旧链路，保持 queue/UI 功能不减。
- 2026-02-26: 通过 `dockrev-api` 全量测试及 web `lint/build/test-storybook` 质量门槛。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
