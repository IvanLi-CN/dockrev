# Dockrev 概览页 Stack services 计数修复 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- services 数量口径冻结为 `GET /api/stacks[].services`（总数，包含 archived），不改为“未归档 services 数量”：与既有 API 语义和用户认知保持一致。
- 回归校验落在仓库既有 Storybook test-runner，而非引入新测试框架：避免为单点展示口径扩大工具链。
- 明确 `services` 字段在 list（number）与 detail（array）两个 endpoint 中类型不同，属于长期易误用点：以契约文档冻结形状，前端不得对 number 取 `.length`。
- 未重命名后端字段（如 `serviceCount`）或改动 API 行为，属于本规范非目标：减少跨端契约变更成本。
- 不改概览页 N+1 请求（list + per-stack detail）策略：本次只修展示口径。
- 遗留风险：若未来后端调整 `services` 语义（例如改为不含 archived），需同步更新契约文档与 UI 文案。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
