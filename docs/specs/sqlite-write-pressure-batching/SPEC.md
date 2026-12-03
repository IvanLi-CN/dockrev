# Dockrev：SQLite 写入压力与批量持久化

> 本文件是长期需求契约；实现状态见 `./IMPLEMENTATION.md`，演进背景见 `./HISTORY.md`。

## Context and Scope

- Context: 101 运行时观测到共享 SQLite 单连接下的领取排队、progress 双写、8 个空闲 worker 轮询与 76MB WAL；一次 package webhook 因 10s 超时丢失，直接导致 `token-ne-api` 未及时发现新版本。
- 本主题是 `job-queue-claim-performance` 与 `overview-homepage-nav` 的后续：前者的索引与慢领取告警契约继续有效，后者的 WAL/busy_timeout 基线保持权威。
- In scope: claim 路径的空写事务、空闲轮询周期、progress 与 event log 的单事务持久化、SQLite runtime PRAGMA 与 checkpoint/optimize 策略。
- Out of scope: 读连接池、`job_logs` 拆库、通用内存 KV cache、redb/PostgreSQL 迁移、保留期与 schema 变更。

## Terms and Interfaces

- `empty claim write`: 队列为空时仍开启 `BEGIN IMMEDIATE` 并提交的领取尝试；它不改变任务状态，只增加 SQLite 写队列压力。
- `progress tick`: 一次需要持久化的任务进度更新。参与 durable event 的路径（operations、discovery、runtime scan、cleanup、GHCR support）对应 `jobs.summary_json.progress` 与一条 `job_logs` event；repo-link backfill 的 summary-only progress 不生成 event。
- `terminal job`: `status` 为 `success`、`failed`、`cancelled` 或 `rolled_back` 的任务。
- Interface: `Db::claim_next_queued_job_by_type`、各 progress 持久化入口、SQLite startup PRAGMAs 与维护任务。

## Requirements

### REQ-SWB-001

- The system MUST 在 `claim_next_queued_job_by_type` 开启 `BEGIN IMMEDIATE` 前执行只读 `EXISTS` 预检查；没有 `queued` 任务时直接返回 `None`，不得开启写事务。
- Inputs: `JobType` 与当前 `jobs` 表状态。
- Outputs: 空队列返回 `Ok(None)`；非空队列沿用现有 FIFO claim 与状态更新。

### REQ-SWB-002

- The system MUST 将 GHCR 与 repo-link 空闲轮询固定在至少 `1000ms`（含 jitter），并保持 worker 数量与现有 FIFO 语义不变。
- Inputs: worker 空闲循环。
- Outputs: 空闲期不产生写事务；新任务最多延迟一个轮询周期被领取。

### REQ-SWB-003

- The system MUST 对参与 durable event 的 progress 路径，在同一 SQLite 事务中更新 `jobs.summary_json` 的 progress 并插入对应的 `job_logs` event 行；不得出现只更新摘要未写 event，或只写 event 未更新摘要。repo-link backfill 的 summary-only progress 不在此条范围内，必须保持单次 summary 写入，不得合成 event。
- Inputs: `job_id`、progress JSON、event JSON。
- Outputs: 原子提交的 progress 摘要与 event 日志。

### REQ-SWB-004

- The system MUST 对 `terminal job` 跳过 progress 摘要更新与 progress event 插入，迟到的 progress 不得覆盖最终 `summary_json`。
- Inputs: 已终态 job 的 progress tick。
- Outputs: 无摘要变更、无新增 progress event；终态 summary 保持 `finish_job` 的结果。

### REQ-SWB-005

- The system MUST 让 operations、discovery、runtime scan、cleanup 与 GHCR support 的 progress 持久化共用同一原子方法；live hub/SSE 的即时事件语义保持不变。
- repo-link backfill MUST 继续使用 summary-only 写入，不属于上述五条 event 路径。
- Inputs: 各任务的 progress 更新。
- Outputs: 所有路径每次 tick 只产生一个事务；SSE 仍先收到内存事件。

### REQ-SWB-006

- The system MUST 在现有 `foreign_keys`、`journal_mode=WAL`、`busy_timeout` 基线之外，应用 `synchronous=NORMAL`、`cache_size=-65536`、`mmap_size=268435456` 与 `journal_size_limit=67108864`。
- Inputs: 应用启动时的主库连接。
- Outputs: 启动后 PRAGMA 查询返回上述值；WAL 写入使用 NORMAL 同步级别。

### REQ-SWB-007

- The system MUST 在启动后及周期性维护中执行 `PRAGMA optimize`，并仅在不存在 `queued`/`running` job 时执行 `wal_checkpoint(TRUNCATE)`；不得自动执行 `VACUUM`。
- Inputs: 主库维护任务与当前 job 状态。
- Outputs: WAL 在空闲低峰可收缩；有活动任务时跳过阻塞式 checkpoint。

## Verification

### VER-SWB-001

- Method: claim 单元测试与代码检查；空队列调用返回 `None`，预检查位于 `BEGIN IMMEDIATE` 之前。
- covers: `REQ-SWB-001`
- Pass condition: 空队列不产生写事务；非空队列仍按 `created_at, id` 领取。

### VER-SWB-002

- Method: worker 配置检查与 101 只读日志观察。
- covers: `REQ-SWB-002`
- Pass condition: 空闲轮询周期不低于 `1000ms`；`slow queued job claim` 不再因空写事务持续出现。

### VER-SWB-003

- Method: DB/集成测试对一次 progress tick 统计事务、摘要与 `job_logs` 行。
- covers: `REQ-SWB-003`
- Pass condition: event-emitting tick 恰好一次摘要更新与一条 event 行，失败时两者都不提交；summary-only repo-link 保持单次摘要写入。

### VER-SWB-004

- Method: 终态 job 上调用 progress 持久化后读取 `summary_json` 与 `job_logs`。
- covers: `REQ-SWB-004`
- Pass condition: 终态 summary 不变，且没有新增 progress event。

### VER-SWB-005

- Method: 现有 progress、SSE、cleanup、discovery 与 runtime scan 回归测试。
- covers: `REQ-SWB-005`
- Pass condition: 各路径行为不变，且均通过同一原子 DB 方法落库。

### VER-SWB-006

- Method: 启动后查询 `PRAGMA synchronous/cache_size/mmap_size/journal_size_limit`。
- covers: `REQ-SWB-006`
- Pass condition: 返回值与契约一致，且请求处理前已生效。

### VER-SWB-007

- Method: 维护任务测试与空闲 101 实例观察。
- covers: `REQ-SWB-007`
- Pass condition: 有活动 job 时跳过 `TRUNCATE`；空闲 checkpoint 后 WAL 明显回落；没有自动 `VACUUM`。

## Related ADRs

- [0024 Keep SQLite and Batch Job Writes Under Pressure](../../adr/0024-sqlite-write-pressure-batching.md)

## Visual Evidence

- None

## References

- `./IMPLEMENTATION.md`
- `./HISTORY.md`
- `./contracts/db.md`
- [Jobs 队列领取索引与慢告警](../job-queue-claim-performance/SPEC.md)
- [SQLite runtime PRAGMAs](../overview-homepage-nav/contracts/db.md)
- [任务历史保留期与游标分页](../job-history-retention-pagination/SPEC.md)
