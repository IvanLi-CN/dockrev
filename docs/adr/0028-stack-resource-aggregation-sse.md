# ADR 0028: Stack 级资源监控由服务端聚合并通过单条 Stack SSE 推送

## Status

Accepted for implementation.

## Context

Stack 详情页的监控分区需要展示 Stack 级资源摘要、按 Service 堆叠的历史曲线与实时更新。现有资源监控只提供 per-service 历史接口与 per-service SSE，以及全局 latest 概览；若由前端按 Service fan-out，一个 Stack 的 N 个 Service 需要 N 条 SSE 连接与 N 个历史请求，会触碰浏览器同源连接上限，并在前端重复实现长窗口桶对齐与聚合。服务端已有统一的采样协调器与 SSE 采样 Hub，更适合承担跨 Service 的对齐与聚合。

## Decision

新增 Stack 级只读资源接口：`GET /api/stacks/{stack_id}/resource-usage/history?window=3m|1h|24h|7d|30d` 返回按时间对齐的 per-service 序列与 Stack 总量；`GET /api/stacks/{stack_id}/resource-usage/events` 提供单条 Stack SSE，复用现有采样 Hub 与事件名，按成员 Service 扇出并在服务端汇总。前端在 `服务` 与 `监控` 分区共用这一条 Stack 连接，切换到 `设置`、页面隐藏或 Stack 归档时关闭。现有 per-service 资源接口保持不变，继续作为 Service 详情页的既有合同。

## Considered Options

- **前端复用 per-service 接口 fan-out**：拒绝。N 个 Service 产生 N 条 SSE 与 N 个历史请求，受浏览器连接上限约束，且长窗口桶对齐、缺口判定与聚合逻辑会在前端重复实现。
- **仅新增 Stack 历史接口，实时仍复用 per-service SSE**：拒绝。仍保留 N 条实时连接问题，也无法保证 Stack 摘要与堆叠图来自同一份对齐样本。
- **为 Stack 单独建立一套采样与存储**：拒绝。现有全局协调器已按 Service 采样并落库；重复采样会增加 Docker Engine 压力并引入两套口径。

## Consequences

- 需要新增 Stack 级 API 契约、聚合与对齐逻辑及后端测试；监控关闭时遵循现有 `409 resource_monitor_disabled` 语义。
- Stack 图表口径依赖未归档 Service 的样本求和；缺失样本不补零，stale 阈值与现有监控一致。
- 单条 Stack SSE 仍在服务端为每个未归档 Service 建立 Hub subscription 与 forwarding task，并在连接建立时逐 Service 调用 `sample_once`；并发查看者会放大该 fan-out 成本。订阅 lag 当前静默忽略，不向客户端发送 per-service error。前端仍对 live/summary 做跨 Service 聚合，服务端 `samples` 主要用于历史缺口与总量对齐。
- 归档 Stack 的资源监控保持只读：前端仍可读取历史但不建立 Stack SSE；events 端点发送 `resource_usage_error`（`stack_archived`）后结束；恢复归档后才恢复实时推送。缺失 Stack 的 history 返回 `200`、`missing: true` 与空序列，events 发送 `resource_usage_error`（`stack_missing`）；无未归档服务的 Stack events 发送 `stack_has_no_services`；运行中关闭监控发送 `resource_monitor_disabled` 后结束。
- Stack 详情离线快照需要缓存默认 `1h` 窗口的 Stack 监控快照，以支持离线只读展示。

## References

- [需求合同](../specs/stack-detail-subpages/SPEC.md)
- [服务资源监控主题](../specs/service-resource-monitoring-sse/SPEC.md)
- [术语表](../../GLOSSARY.md)
