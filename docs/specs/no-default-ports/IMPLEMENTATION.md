# Dev/CI：禁用默认端口（统一高位端口） 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 已落地 `web` 四个开发/测试服务的显式高位端口与 strictPort 语义、统一 env 覆盖入口及文档/CI 口径；2026-01-23 CI 验证通过，计划完结。
- Legacy source: `docs/plan/0010:no-default-ports/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1：统一端口分配与覆盖入口（按契约落地）。
- M2：`web` 的 dev / preview / storybook / test-storybook 全部遵循高位端口策略，并可被测试覆盖（默认端口行为、env 覆盖、参数透传覆盖、端口占用行为）。
- M3：文档与 CI 口径对齐（README / 相关计划契约更新 + CI 稳定性验证）。
- 实现事实：落地 `web` 端口 env 默认值与 `strictPort`；调整 Storybook/test-storybook 端口与脚本入口；更新相关文档端口说明。
- 预留端口区间 `50884`–`50887`，对应 dev / preview / storybook / test-storybook；Dockrev API 仍为 `0.0.0.0:50883`。
- 验证结论：2026-01-23 CI 验证通过。

## References

- `./SPEC.md`
- `docs/plan/0010:no-default-ports/PLAN.md`
