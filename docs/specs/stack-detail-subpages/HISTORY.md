# Dockrev：Stack 详情页三分区（服务 / 监控 / 设置） 主题历史

> 这里记录主题局部生命周期、替换、兼容性与必要背景；完整 ADR 取舍保留在 `docs/adr/`。单次任务流水账不放这里，规范正文仍以 `./SPEC.md` 为准。

## Lifecycle / Compatibility

- 新建主题；`/services/:stackId` 继续作为默认 `服务` 分区的 canonical 地址，新增 `/services/:stackId/services`、`/services/:stackId/monitoring`、`/services/:stackId/settings` 分区地址。
- 现有 per-service 资源监控接口、`GET/PUT /api/stacks/{stack_id}/settings`、归档/恢复/永久删除接口保持兼容；Stack 级资源历史与单条 Stack SSE 为新增读接口。
- 现有 `/services` 归档区入口保留，不因本主题迁移或移除。

## Replacements / Background

- 2026-12-21: 新建本 spec，冻结 Stack 详情页 `服务 / 监控 / 设置` 三分区、默认 `服务`、route-backed tabs、Stack 级资源聚合与单条 Stack SSE、双向指标负半轴堆叠图、服务列表与设置分区边界。
- 2026-12-21: 决定 Stack 级资源监控由服务端聚合并提供单条 Stack SSE，而非前端按 Service fan-out；理由与取舍见 ADR 0028。
- 2026-12-21: 明确首版不新增 Stack 级自动回滚或备份默认策略；归档与缺失 Stack 的设置操作复用既有接口。

## Related Changes

- PR #483：实现 Stack 详情三分区、Stack 级资源监控与设置边界；视觉证据见 `./assets/`。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
- [ADR 0028: Stack 级资源监控由服务端聚合并通过单条 Stack SSE 推送](../../adr/0028-stack-resource-aggregation-sse.md)
