# Dockrev API/Web：修复 check jobs 并发与退出未收尾 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 并发护栏选择返回 `409 Conflict` 而非静默复用现有 job：让调用方明确知道已有任务，并可用 `existingJobId` 跳转查看。
- stale 阈值默认取 `2h` 的保守值，避免误杀慢 registry/网络波动下的长耗时 check；stale job 采用“先终态化再新建”的自愈路径，而不是直接报冲突。
- 退出收尾做成 best-effort 并在启动时兜底，因为容器部署下退出窗口不可靠；一致性由下次启动扫描保证。
- 拒绝新增 `queued` 状态与调度器，也拒绝新增 `terminated` 状态列：用 `failed` + summary/log 中的 terminated details 表达，避免 schema 迁移。
- 明确不改候选 tag 选择与版本推测，也不重做 update job 并发策略。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
