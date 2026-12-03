# Dockrev：Update Job 进度从“0→100 跳变”改为持续可观测

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

update job 进度原按 stack 维度累计；当 `total_stacks=1` 且该 stack 内有多个 service 时，运行期间长期显示 `0%`，完成瞬间跳到 `100%`，用户无法判断任务是否在推进，体验接近“卡死”。现有执行器默认一次性回收命令输出，不支持 pull 过程实时进度消费。

## 目标 / 非目标

### Goals

- 提供多容器更新任务真实可感知的运行中进度，不再长时间固定 `0%`。
- 在不破坏现有 API 的前提下，增强 update job 的 progress 更新粒度。
- 保持失败/回滚路径可观测，最终状态语义不变。

### Non-goals

- 不改造任务队列模型。
- 不要求首版实现严格字节级下载百分比精度。
- 不新增外部 API 字段，不全量重构 runner 或日志系统。

## 范围（Scope）

### In scope

- 后端：update job 进度改为服务级阶段推进（pull/up/health/complete）。
- 后端：增加流式命令执行能力，用于可选解析 pull 过程进度（best-effort，失败降级）。
- 前端：Queue 与 JobDetail 对“running + percent=0 但持续刷新”使用 indeterminate 展示，避免误导。

### Out of scope

- 新增外部 API 字段。
- 全量重构 runner 或日志系统。

## 需求（Requirements）

### MUST

- 单 stack、多 service 的 update job 运行中 `percent` 需出现持续增长（而非仅 0/100）。
- `GET /api/jobs`、`GET /api/jobs/{id}`、`/api/jobs/{id}/events` 的数据结构保持兼容。
- `percent` 全程单调不减，终态 success 时为 100。
- 失败路径下 progress 与 message/phase 要能定位所处阶段。

### SHOULD

- pull 过程在支持的运行环境下尽量输出更细粒度进度。
- 不支持流式解析时自动回退到阶段进度，不影响任务执行。

## 行为规格

- 进度模型：按 service 的阶段（`pull` → `up` → `health` → `complete`）推进，替代 stack 维度累计；单 stack 多 service 时 `percent` 持续变化。
- 单调性：`percent` 全程单调不减；终态 `success` 为 100，失败时 `percent < 100` 且保留失败阶段信息。
- pull 进度：runner 支持流式消费命令输出，pull 解析为 best-effort 增强；解析失败或环境不支持时自动回退到阶段进度，任务执行不受影响。
- 前端展示：`running + percent=0` 但持续刷新时使用 indeterminate，避免显示为停滞的 0%。
- API/SSE 兼容：`/api/jobs`、`/api/jobs/{id}`、`/api/jobs/{id}/events` 结构不变，无新增外部字段。

## 验收标准

- Given 单 stack、4 services 的 update job，When 任务运行中，Then 页面进度不应长时间固定 `0%`，应持续变化或明确为 indeterminate 执行中。
- Given update job 运行中，When 通过 SSE/轮询查看进度，Then `percent` 单调不减，`message/currentTarget` 能体现当前 service/阶段。
- Given update job 执行失败，When 任务结束，Then 状态为 failed，`percent < 100`，并保留失败阶段信息。

## 验证

- `cargo test -p dockrev-api updater`
- `cargo test -p dockrev-api api::tests::check_job_exposes_progress_in_detail_and_list`
- `bun run --cwd web build`

## 参考

- `crates/dockrev-api`
- `web/`
- `docs/plan/6uedm:update-job-progress-live/PLAN.md`（pending delete approval）
