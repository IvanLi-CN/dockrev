# Dockrev：SQLite 写入压力与批量持久化 实现状态

> 当前有效规范仍以 `./SPEC.md` 为准；这里记录实现覆盖、交付进度与 rollout 相关事实，避免这些细节散落到 PR / Git 历史里。

## Current Status

- Implementation: 已实现，待 101 rollout 验证
- Lifecycle: active
- Catalog note: claim 预检查、原子 progress、PRAGMA 与维护任务已实现；本地测试通过。

## Implementation Coverage

- Requirement coverage:
  - `REQ-SWB-001`: `db/jobs.rs` 在 `BEGIN IMMEDIATE` 前执行只读 `EXISTS` 预检查。
  - `REQ-SWB-002`: `ghcr_webhook_jobs.rs` 与 `repo_link_backfill.rs` 空闲轮询改为 `1000ms + jitter`。
  - `REQ-SWB-003` / `REQ-SWB-004` / `REQ-SWB-005`: `db/job_summaries.rs` 的 `set_job_progress_with_event` 单事务写入，`job_progress.rs` 统一 event 构造，operations、discovery、runtime scan、cleanup 与 GHCR support 五条 event 路径已切换。
  - `REQ-SWB-003` exception: `repo_link_backfill.rs` 继续通过 `set_job_progress` 只写 summary，不生成 event；这是显式的 summary-only 路径。
  - `REQ-SWB-006` / `REQ-SWB-007`: `db/mod.rs` 应用写入 PRAGMA，`db/sqlite_maintenance.rs` 提供 optimize/checkpoint 方法，`main.rs` 每 6 小时在无活动任务时执行。
- Verification commands:
  - `cargo test -p dockrev-api db::jobs::tests`：16 passed。
  - `cargo test -p dockrev-api progress`：35 passed。
  - `cargo test -p dockrev-api github_packages_webhook`：42 passed。
  - `cargo clippy -p dockrev-api --all-targets -- -D warnings`：OK。
  - `cargo fmt --all -- --check`：OK。
- Rollout facts: 代码改动已实现，尚未部署到 101；无生产 rollout。

## Coverage / rollout summary

- 101 只读诊断已确认单连接排队、空轮询、progress 双写与 WAL 高水位是主要写入压力来源。
- 本地实现覆盖空 claim 预检查、progress 单事务、写入 PRAGMA 与空闲 checkpoint；未执行数据库迁移。

## Remaining Gaps

- 待 101 rollout 验证 `slow queued job claim`、WAL 收缩与 webhook 响应时间。
- 待补充 101 部署后的前后对比指标。

## Related Changes

- None

## References

- `./SPEC.md`
- `./HISTORY.md`
- `./contracts/db.md`
