# Dockrev：digest-tags snapshot 持久化（不再 live scan） 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 选择“扫描时落库、UI 只读快照”而非“打开时 live 扫描 + 缓存”：UI 行为不应决定数据口径，快照才能与 check/runtime-scan 的时间点对齐。
- 放弃“按 tag 更新时间排序的最近 X 个”：Registry v2 `tags/list` 不提供更新时间，避免为此引入 registry 适配工程。
- 快照存为单行 compact JSON（每 digest 一行）并按 service prune：结构简单、读取一次即成，且避免表无限增长。
- 保留 `/api/services/:id/digest-tags` 作为调试端点：不破坏既有可观测性，但 Web 不再依赖。
- 接受扫描耗时增长风险，用深度限制（X=100）+ 并发/预算控制兜底。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
