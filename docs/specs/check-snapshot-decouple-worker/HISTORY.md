# Dockrev：check 提速（无更新跳过 snapshot）+ digest tags 异步去重采集 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 把 snapshot 采集从 check 主链路剥离，而不是在 check 内加条件判断跳过：候选判定与“当前版本 tags 展示数据”本质是两条数据通路，耦合会持续放大 check 耗时与 registry 压力。
- 去重键定为 `image_repo + digest + host_platform`：只靠 image 会误命中不同 digest，忽略平台会混淆多架构 manifest。
- 启动预热 + 仅 digest 变化时增量采集，避免每次 check 重采；快照数据允许短暂缺失，改由 pending 态与前端轮询承接。
- pending 轮询以 `retryAfterMs` 节奏并在 popover 关闭时停止，防止瞬时请求放大。
- 接受单进程去重无法覆盖多实例并发：以 DB 主键幂等 + 重复触发可接受（最终一致）兜底，不引入分布式任务系统。
- 明确不改 candidate 选择与更新执行语义，也不做旧 `service_digest_tags_snapshots` 历史数据迁移工具链或管理页配置项。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
