# Dockrev：check 提速（无更新跳过 snapshot）+ digest tags 异步去重采集

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

check 主链路会在每个 service 检查后持久化 digest-tags snapshot，即使该 service 没有可更新候选也会执行这部分采集。这会把“候选判定”与“当前版本 tags 展示数据”耦合在同一路径上，增加 check 耗时并放大 registry 请求压力。

## 目标 / 非目标

### Goals

- check 主链路不再执行 digest-tags snapshot 采集（无更新路径优先提速）。
- snapshot 采集拆分为独立任务，并按 `image_repo + digest + host_platform` 做全局去重。
- 程序启动后对当前已知 digest 触发一次预热采集；后续仅在 digest 变化时触发增量采集。
- snapshot API 支持 pending 响应，前端 popover 在 pending 状态下自动轮询直到 ready。

### Non-goals

- 不改变 candidate 选择与更新执行语义。
- 不引入跨实例分布式任务系统（仅单进程去重 + DB 幂等）。

## 范围（Scope）

### In scope

- `crates/dockrev-api/src/service_check.rs`：check 链路移除 snapshot 持久化调用。
- `crates/dockrev-api/src/db.rs`：新增全局 snapshot 存储（按 `image_repo + digest + host_platform`）。
- `crates/dockrev-api/src/api/mod.rs`：`digest-tags-snapshot` 返回 `ready/pending` 两态，并在缺失时 enqueue。
- `crates/dockrev-api/src/runtime_scan.rs`、update 路径与 startup：在 digest 变化与启动预热时触发采集任务。
- `web/src/components/*Version*Popover.tsx` 与 `web/src/api.ts`：pending 展示 + 轮询。
- 对应 API/单元测试与前端测试更新。

### Out of scope

- 旧 `service_digest_tags_snapshots` 历史数据迁移工具链。
- 新增管理页配置项（例如 worker 队列可视化）。

## 需求（Requirements）

### MUST

- check 主链路不执行 snapshot 采集，无论 service 是否存在可更新候选。
- 采集任务以 `image_repo + digest + host_platform` 为全局去重键，同 key 并发触发只执行一次。
- 启动时对已有 `current_digest` 服务记录触发一次预热采集。
- `update` 与 `runtime_scan` 导致 digest 变化时自动触发新 digest 的采集。
- `digest-tags-snapshot` 支持 `pending` 响应并在缺失时 enqueue；前端在 pending 时显示“采集中”并轮询直至 `ready`。

### SHOULD

- pending 响应携带 `retryAfterMs`，前端遵循该间隔轮询，并在 popover 关闭时停止轮询。

## 行为规格

- check 链路：候选判定与 snapshot 采集彻底解耦，`check all` 不再为无更新的 service 触发 snapshot 扫描/持久化。
- 去重与幂等：单进程内按 `image_repo + digest + host_platform` 去重；DB 主键保证幂等，重复触发可接受，以最终一致为准。
- 触发时机：startup 预热（已有已知 digest）、digest 变化（update/runtime_scan 完成后）。
- API 两态：`ready` 直接返回 snapshot；`pending` 表示采集中（并可带 `retryAfterMs`），前端轮询直到 `ready`。

## 验收标准

- Given 触发 `check all` 且 service 无 digest 更新，When check 运行，Then 不再执行 snapshot 扫描逻辑。
- Given 两个 service 指向同一 `image_repo + digest + host_platform`，When 同时触发采集，Then 实际只执行一次采集任务。
- Given 程序启动，When 存在 `current_digest` 服务记录，Then 会触发一次预热采集。
- Given update/runtime-scan 导致 digest 变化，When 任务完成，Then 会自动触发新 digest 的 snapshot 采集。
- Given popover 请求 snapshot 且数据暂缺，When API 返回 pending，Then 前端显示“采集中”并轮询，直至 ready。

## 验证

- `cargo test -p dockrev-api`
- `bun run --cwd web lint`
- `bun run --cwd web build`
- 覆盖：check 不再触发 snapshot 持久化、snapshot pending → ready、全局去重键生效（多 service 同 key 单次采集）、启动预热与 digest 变化触发采集。

## 参考

- `crates/dockrev-api/src/service_check.rs`
- `crates/dockrev-api/src/db.rs`
- `crates/dockrev-api/src/api/mod.rs`
- `crates/dockrev-api/src/runtime_scan.rs`
- `web/src/api.ts`
- `docs/plan/4cn9r:check-snapshot-decouple-worker/PLAN.md`（pending delete approval）
