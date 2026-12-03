# Dockrev：SQLite 写入压力与批量持久化 主题历史

> 这里记录主题局部生命周期、替换、兼容性与必要背景；完整 ADR 取舍保留在 `docs/adr/`。单次任务流水账不放这里，规范正文仍以 `./SPEC.md` 为准。

## Lifecycle / Compatibility

- 新主题，承接 `job-queue-claim-performance` 的后续 follow-up；其索引与慢领取告警契约继续有效。
- 与 `overview-homepage-nav` 的 SQLite runtime PRAGMA 基线兼容；本主题只扩展写入压力相关 PRAGMA 与维护策略。

## Replacements / Background

- 2026-12-03: 101 诊断确认单连接 `tokio-rusqlite`、8 个空闲 worker 轮询、progress 双写与 76MB WAL 共同放大写入排队；一次 GitHub package 投递因 10s 超时丢失。
- 2026-12-03: 决策保留 SQLite，不迁移 redb/PostgreSQL；先移除空写事务、合并 progress 写并调优 PRAGMA。理由见 ADR 0024。
- 2026-12-03: 通用内存 KV cache 不进入本主题；它不减少写事务，且会引入 jobs/services/candidates 的一致性风险。

## Related Changes

- None. Record PR, commit, review, and compatibility references here; do not add task history to `SPEC.md`.

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
- [ADR 0024](../../adr/0024-sqlite-write-pressure-batching.md)
- [job-queue-claim-performance](../job-queue-claim-performance/SPEC.md)
- [overview-homepage-nav SQLite runtime PRAGMAs](../overview-homepage-nav/contracts/db.md)
