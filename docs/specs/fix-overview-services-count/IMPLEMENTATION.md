# Dockrev 概览页 Stack services 计数修复 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 概览页组头 services 计数改为消费 `StackListItem.services`，并补齐 Storybook 回归场景与 number/array 误用约束；计划未记录具体检查结果。
- Legacy source: `docs/plan/0009:fix-overview-services-count/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1 已完成：组头 “services 数量” 使用 `GET /api/stacks` 的 `StackListItem.services`。
- M2 已完成：新增 Storybook + test-runner 回归校验，覆盖 “services>0 且无 candidate” 场景。
- M3 已完成：静态/类型约束避免对 `StackListItem.services`（number）使用 `.length` 等数组用法。
- 计划列出的质量门槛：`web` 的 `npm run build`、`npm run lint`、`npm run test-storybook`（计划未记录运行结果）。
- 契约文档补充保留在 legacy 目录：`contracts/README.md`、`contracts/http-apis.md`（未复制）；服务端行为未改动。

## References

- `./SPEC.md`
- `docs/plan/0009:fix-overview-services-count/PLAN.md`
