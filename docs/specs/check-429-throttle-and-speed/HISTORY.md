# Dockrev API：check 429 限流与中档提速 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 选择“429 感知重试 + per-host 闸门 + job 级缓存”的组合，而不是激进自适应并发：目标是中档稳妥提速，优先稳态，避免以复杂度换取不确定收益。
- 重试策略：优先遵循服务端 `Retry-After` 并做上限裁剪；无该响应头时用指数退避（base `250ms`）+ 抖动，重试上限 `3` 次，保证等待有界。
- 缓存生命周期限定在单次 check job 内，避免跨任务污染与陈旧数据误命中；缓存键必须含 registry/name/tag/host_platform。
- 参数全部 env 可调，默认保守，并在 PR 中给出调参建议；拒绝引入管理端 UI 开关。
- 风险取舍：限流过严会拉长总耗时、重试会引入额外等待，两者均以“有界”为前提缓解；单服务失败仍走既有降级，不允许阻塞整任务终态收尾。
- 后续演进：并行度最终提升为 `check=7`、registry per-host `5`，由独立规范 `docs/specs/check-parallelism-7-registry-5/SPEC.md` 接管，本计划的 `8`/`3` 不再作为现行合同。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
