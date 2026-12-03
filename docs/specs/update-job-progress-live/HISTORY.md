# Dockrev：Update Job 进度从“0→100 跳变”改为持续可观测 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 根因是进度按 stack 维度累计：`total_stacks=1` 且含多 service 时，唯一 stack 未完成即恒为 0%，所以改为服务级阶段推进而不是调整 stack 计数。
- pull 的字节级进度被定义为 best-effort 增强：不同 compose 版本输出格式差异大、解析稳定性不确定，解析失败必须自动降级到稳定的阶段进度，不能影响任务执行。
- 前端以 indeterminate 处理“running + percent=0 但仍在刷新”，避免把真实推进误显示为停滞；同时不改 API 字段，保持客户端兼容。
- 失败路径保留 phase/message 并令 `percent < 100`，以便定位失败阶段；success 才置 100。
- 明确不做队列模型改造和 runner/日志系统全量重构。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
