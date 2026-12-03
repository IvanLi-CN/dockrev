# Dockrev：`check all` 提速 + 任务进度可观测性统一 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 采用“有界并发 + 节流进度写入/日志”的稳妥提速路径，而非无上限并发：并发提升会增加 registry 限流（429）概率，必须固定上限并保留可终止的失败降级路径。
- 进度模型统一覆盖 `check / update / runtime_scan` 三类任务，并复用同一 `progress` 结构与 `job_progress` SSE 事件，避免各任务类型各写一套展示逻辑。
- 明确不新增数据库列、不重构队列、不拆 worker 进程：进度信息由现有 job 记录与 SSE 通道承载。
- 兼容“无 progress 的历史任务”作为硬性要求，防止上线后旧任务在列表/详情页异常。
- 业务语义（候选选择、更新策略、回滚）保持不变，提速不得以改变判定结果为代价。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
