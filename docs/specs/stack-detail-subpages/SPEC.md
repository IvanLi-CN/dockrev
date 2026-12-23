# Dockrev：Stack 详情页三分区（服务 / 监控 / 设置）

> 本文是 Stack 详情页三分区信息架构、Stack 级资源监控与 Stack 设置入口的长期需求合同。实现覆盖见 `./IMPLEMENTATION.md`，主题生命周期与决策背景见 `./HISTORY.md`。

## Context and Scope

- Context: 现有 `StackDetailPage` 把 hero、meta 卡、自动更新结果、最近更新记录与服务列表堆叠在单一页面，缺少分区与深链；资源监控目前只有 Service 级历史与 SSE，Stack 级只能依赖前端 fan-out；Stack 级设置目前只有自动更新策略，且与展示内容混在同一页面。
- In scope: Stack 详情页三个 route-backed 分区（服务 / 监控 / 设置）、共享页头与 topbar 动作、Stack 级资源监控（历史、单条 SSE、摘要、按 Service 堆叠图、双向指标负半轴）、服务列表字段与行交互、Stack 设置内容（自动更新策略、Stack 信息、归档/恢复、缺失 Stack 永久删除入口）、聚合与空/禁用/stale 口径、归档/缺失 Stack 行为、离线只读快照、移动端适配、Storybook 与视觉证据要求。
- Out of scope: 新增 Stack 级自动回滚或备份默认策略及其 Service 继承语义；Service 详情页内部结构改造；Overview / Services 总览页信息架构重做；更新、回滚与生命周期执行语义变更；资源采样协调器、Docker Engine 采集通道与存储保留策略变更；告警规则与阈值通知；`/services` 归档区既有入口迁移。

## Terms and Interfaces

- `Stack 详情页（stack detail page）`: 一个 **Stack** 的运维工作区，由**服务**、**监控**、**设置**三个分区组成，默认进入**服务**分区。
- `Stack 资源占用（stack resource usage）`: 一个 **Stack** 内各未归档 **Service** 的容器资源样本（多副本按 `containerCount` 合并）之和；历史序列按采样时刻对齐，当前摘要取各服务最新可用样本之和（以摘要时间对齐）；没有样本的 Service 不计为 0，已归档 Service 不计入。
- `Stack 资源堆叠图（stack resource stacked chart）`: 按指标拆分的堆叠面积图，每一层是一个 **Service**，各层之和表示该 **Stack** 在该指标上的**Stack 资源占用**；双向指标共用一张带零轴与负半轴的堆叠图。
- `双向资源指标（bidirectional resource metric）`: 同一指标包含方向相反的两类数据：网络为 RX（下载，正向）与 TX（上传，负向）；磁盘 I/O 为 Read（正向）与 Write（负向）。
- `候选更新版本（candidate update version）`: 一个 **Service** 当前最新可更新候选所展示的版本：有解析版本时使用解析版本，否则使用候选 tag；它与已部署镜像版本是两个不同的展示值；同 tag 新 digest 更新时两者 tag 相同，仅 digest 不同。
- `归档 Service（archived service）`: 用户主动隐藏的 Service。Dockrev 保留其管理记录与恢复入口；它不出现在 **Stack 详情页** 的**服务**分区中，也不计入**Stack 资源占用**。

| Interface | Kind | Change | Notes |
| --- | --- | --- | --- |
| `/services/:stackId` | Web route | Modify | Canonical 地址映射到默认 `服务` 分区。 |
| `/services/:stackId/services` | Web route | New | 显式 `服务` 分区地址，解析到同一页面。 |
| `/services/:stackId/monitoring` | Web route | New | `监控` 分区地址。 |
| `/services/:stackId/settings` | Web route | New | `设置` 分区地址。 |
| `GET /api/stacks/{stack_id}/resource-usage/history` | HTTP API | New | `window` 取值为 `3m / 1h / 24h / 7d / 30d`；返回按时间对齐的 per-service 序列与 Stack 总量。 |
| `GET /api/stacks/{stack_id}/resource-usage/events` | HTTP API | New | 单条 Stack SSE，复用现有采样 Hub 与事件命名（`resource_usage_snapshot`、`resource_usage_tick`、`resource_usage_error`）。 |
| `GET /api/stacks/{stack_id}/settings`、`PUT /api/stacks/{stack_id}/settings` | HTTP API | Reuse | 继续承载 Stack 级 `autoUpdatePolicy`。 |
| `POST /api/stacks/{stack_id}/archive`、`POST /api/stacks/{stack_id}/restore`、`DELETE /api/stacks/{stack_id}` | HTTP API | Reuse | 继续承载归档、恢复与永久删除缺失记录。 |

## Requirements

### REQ-SDS-001

- Stack 详情页 MUST 提供三个 route-backed 分区，顺序固定为 `服务`、`监控`、`设置`，默认进入 `服务`。
- `/services/:stackId` MUST 作为默认 `服务` 分区的 canonical URL；`/services/:stackId/services` MUST 解析到同一分区；`/services/:stackId/monitoring` 与 `/services/:stackId/settings` MUST 直达对应分区。
- 分区切换 MUST 更新路由且不清空当前 Stack 上下文；刷新、前进后退与深链 MUST 落到对应分区；旧 `/services/:stackId` 链接 MUST 保持可用。
- 服务树点击 Stack 进入 Stack 详情 MUST 落到默认 `服务` 分区；点击 Service 继续遵守 `detail-route-service-navigation` 的既有合同。

### REQ-SDS-002

- tabs 上方 MUST 只保留紧凑 hero（Stack 名、归档/运行状态、服务数、需关注数）与 topbar 动作（Stack 生命周期、返回服务、刷新）。
- 现有 4 张重复 meta 卡 MUST 移除；Stack ID、Compose 类型/文件与 env file MUST 移入 `设置` 分区的只读 Stack 信息卡。
- 共享页头 MUST NOT 承载监控摘要；移动端 Stack 详情页头 MUST 继续遵守既有“完整 Dockrev 字标、无服务名或监控摘要区域”的合同。
- `自动更新结果` 摘要卡与抽屉编辑入口 MUST 归属 `设置` 分区；`最近更新记录` MUST 保留在 `服务` 分区服务列表下方；`监控` 分区 MUST 只承载监控内容，不得混入配置或任务记录；页面 MUST NOT 新增第四个分区。

### REQ-SDS-003

- `监控` 分区 MUST 展示现有服务资源监控的五项指标：CPU、内存（used / limit）、网络（RX/TX 速率）、磁盘 I/O（Read/Write 速率）、PIDs；CPU 与内存 MUST 作为主摘要卡，其余为次摘要卡。
- Stack 总 CPU MUST 为各未归档 Service `cpuPercent` 之和，沿用 Docker 口径，可超过 100%，不得换算或伪称宿主机核数或容量。
- Stack 总内存 MUST 为各未归档 Service `memUsedBytes` 之和；分母 MUST 为提供正数 `memLimitBytes` 的 Service 的上限之和；没有任何 Service 提供上限时 MUST 只显示已用内存，不得伪造宿主机内存总量。
- 网络与磁盘摘要 MUST 分别显示合计 RX/TX 速率与 Read/Write 速率；PIDs MUST 显示合计值。
- 摘要 MUST 同时展示有数据服务数、无数据服务数与 stale 状态。

### REQ-SDS-004

- 图表区 MUST 为每项指标提供独立堆叠图（CPU、内存、网络、磁盘 I/O、PIDs），每一层是一个未归档 Service，各层之和为该指标上的 Stack 资源占用；不得把不同单位的指标混入同一张图。
- 双向资源指标 MUST 使用同一张带零轴与负半轴的堆叠图：RX 与 Read MUST 位于正半轴（向上），TX 与 Write MUST 位于负半轴（向下）；正负两侧 MUST 各自按 Service 堆叠，不得拆成两张独立图。
- 堆叠图 MUST 使用按 Stack 服务顺序固定的每 Service 配色；图例 MUST 展示服务名与当前值，并允许点击隐藏或显示对应 Service；服务数多时图例 MUST 换行或滚动，不得聚合为“其他”而隐藏单个 Service 数据。
- 时间窗 MUST 支持 `3m / 1h / 24h / 7d / 30d`，默认 `1h`；`3m / 1h / 24h` MUST 叠加页面打开后的 1s 实时样本，`7d / 30d` MUST 只展示桶均值，不得混入实时原始点。
- 短窗口 tooltip MUST 展示时间、Stack 总量与按当前值排序的各 Service 数值（含占比）；`7d / 30d` tooltip MUST 展示桶均值总量与各 Service 均值，不得叠加逐 Service 峰值标记。
- 历史采样缺口 MUST 断线展示，不得连线或补零；实时 SSE 样本 MUST NOT 改变历史缺口判定；Stack 堆叠图 MUST NOT 叠加 Service 生命周期事件标记。

### REQ-SDS-005

- 后端 MUST 提供 Stack 级历史接口 `GET /api/stacks/{stack_id}/resource-usage/history?window=...`，返回按时间对齐的 per-service 序列与 Stack 总量；`window` 合法值与现有 Service 接口一致，非法值 MUST 返回 `400`。
- 后端 MUST 提供单条 Stack SSE `GET /api/stacks/{stack_id}/resource-usage/events`，复用现有采样 Hub 与事件名（`resource_usage_snapshot`、`resource_usage_tick`、`resource_usage_error`）；前端 MUST NOT 为同一 Stack 建立 N 条 per-service SSE。
- 全局资源监控关闭时，Stack history 与 events MUST 返回 `409` 且 `details.reason=resource_monitor_disabled`（与现有 Service history/events 一致）；前端 MUST 显示禁用态并提供前往系统设置的入口，不得建立 SSE。
- 前端 MUST 在页面可见、在线、监控启用且 Stack 未归档时，为 `服务` 与 `监控` 分区共用唯一一条 Stack SSE；切换到 `设置` 分区、页面隐藏或 Stack 归档时 MUST 关闭连接；回到前台 MUST 以新的 snapshot 恢复；任意时刻 MUST NOT 保留两条活跃 Stack 资源流。归档 Stack 仍可只读拉取历史，但 MUST NOT 建立 SSE。
- `监控` 分区的时间窗选择 MUST 在当前页面会话内保留，刷新页面后 MUST 回到默认 `1h`。
- 现有 per-service 资源监控接口与语义 MUST 保持不变。

### REQ-SDS-006

- `服务` 分区 MUST 以列表形式展示该 Stack 内未归档 Service，列为：服务名（含运行态）、当前镜像 tag、CPU%、内存（used / limit）、候选更新版本、状态。
- 当前镜像 tag MUST 复用现有版本展示语义与组件（含 `resolvedTag`、版本 popover 与“同标签新 digest”提示）；候选更新版本 MUST 显示 `candidate.resolvedTag ?? candidate.tag` 并复用 `resolveCandidateVersionState` 的展示结果。
- 无候选时状态 MUST 统一显示现有共享 `statusLabel` 的「无更新」，不得使用局部「无候选」文案。
- 列表资源列 MUST 只展示 CPU 与内存；网络、磁盘 I/O、PIDs MUST 留在 `监控` 分区。
- 列表顺序 MUST 保持 Stack 服务顺序（Compose 定义顺序）；首版 MUST NOT 增加排序或筛选控件。
- 整行 MUST 作为进入对应 Service 详情的单一链接（键盘可达），不得在同一行内重复放置“详情”按钮或行内更新按钮；更新操作继续在 Service 详情或 Overview 执行。
- 在线、监控启用且 Stack 未归档时，资源列 MUST 跟随页面级 Stack SSE 实时刷新；监控关闭时 MUST 显示 `--`；离线且监控启用时 MUST 使用只读快照值；归档 Stack 只读展示最近可用样本。
- 已归档 Service MUST NOT 出现在主列表，也不显示数量入口；其恢复继续在 `/services` 归档区完成。

### REQ-SDS-007

- `设置` 分区首版 MUST 包含：Stack 自动更新策略摘要卡与抽屉编辑入口（复用现有 `AutoUpdatePolicyResultCard` / `AutoUpdatePolicyDrawer` 语义与保存流程，继续展示服务结果明细）、只读 Stack 信息卡（Stack ID、Compose 类型/文件、env file）、归档/恢复归档入口；缺失 Stack MUST 提供永久删除缺失记录入口（带删除预览与确认）。
- 保存自动更新策略 MUST 复用 `PUT /api/stacks/{stack_id}/settings`，保存后 MUST 刷新 stack、settings 与 policy，并保留现有管理事件发布与策略重评估语义。
- Stack 生命周期动作（启动/停止/重启）MUST 继续保留在 topbar，不得移入 `设置` 分区。
- `/services` 现有归档、恢复与永久删除入口 MUST 保留，不得迁移或移除。
- 本主题 MUST NOT 新增 Stack 级 `autoRollback` 或备份默认策略及其 Service 继承语义。
- 离线只读快照状态下 `设置` 分区所有写操作 MUST 禁用并说明原因；归档 Stack 的自动更新策略编辑按 REQ-SDS-009 保留。

### REQ-SDS-008

- Stack 资源占用 MUST 等于该 Stack 内各未归档 Service 的容器资源样本之和；历史序列 MUST 按采样时刻对齐，当前摘要 MUST 取各服务最新可用样本之和（以摘要时间对齐）；多副本 MUST 继续由 Service 样本的 `containerCount` 合并，不得按容器重复计数。
- 无样本、已停止或采样缺失的 Service MUST NOT 按 0 计入总量，也不得伪造堆叠面积；图表对应时段 MUST 留空或断线，摘要 MUST 标注无数据服务数。
- 样本超过 stale 阈值（`2 × 采样周期`，至少 `60s`）MUST 标记为 stale，且 MUST NOT 当作当前值展示。
- 全局资源监控关闭时，`监控` 分区 MUST 显示禁用态与前往系统设置的入口；`服务` 分区资源列 MUST 显示 `--`；两者均 MUST NOT 建立 SSE。
- 已归档 Service MUST 不计入 Stack 资源占用，也不出现在 `服务` 分区。

### REQ-SDS-009

- 归档 Stack MUST 可打开三个分区；`服务` 与 `监控` MUST 以只读方式展示（`监控` 可读取历史但不建立 SSE）；`设置` 分区 MUST 保留自动更新策略可编辑，并提示“归档期间不参与自动更新，恢复后生效”，同时提供恢复归档入口。
- 缺失 Stack MUST 可打开 Stack 详情；`监控` 分区 MUST 显示缺失态（无容器、无数据）且不得建立 SSE；`服务` 分区 MUST 列出带缺失标记的服务且只读；`设置` 分区 MUST 提供 Stack 信息、归档/恢复与永久删除记录入口。
- 归档 Stack 的生命周期动作 MUST 继续禁用；归档 Stack 或归档 Service 不得因本主题获得新的自动更新资格。

### REQ-SDS-010

- Stack 详情只读快照（IndexedDB，`version` 升为 `3`）MUST 纳入 `stack`、`jobs`、`settings/policy` 与 Stack 监控快照（默认 `1h` 窗口的对齐 per-service 序列与 Stack 总量）。
- 离线时三个分区 MUST 能展示最近可用快照并带只读提示与快照时间；所有写操作 MUST 禁用；`监控` 分区 MUST NOT 建立 SSE；`服务` 分区资源列 MUST 使用快照值。
- 快照 MUST 继续遵守现有新鲜度窗口与只读缓存键约定；旧版本快照 MUST 安全失效并重新拉取，不得错误解析。

### REQ-SDS-011

- 在 `320px` 至 `960px` 视口下，三个 tabs MUST 保持单行且不产生横向溢出；空间不足时 MUST 复用 service detail 的可滚动 tabs 壳层语义。
- `服务` 分区窄屏 MUST 改为卡片行展示（服务名、tag、CPU/内存、候选更新版本、状态），不得依赖横向滚动。
- `监控` 分区窄屏摘要卡 MUST 使用 2 列网格且 CPU/内存位于首行；图表工具栏 MUST 折行；图例 MUST 换行或可滚动；双向堆叠图 MUST 保持正负半轴与零轴可读。
- 所有分区 MUST 在深色/浅色主题下保持可读对比度，并遵守 reduced-motion 要求。

### REQ-SDS-012

- Storybook MUST 提供 Stack 详情页三个分区的桌面与移动端稳定入口，并覆盖：默认 `服务` 分区与路由 tabs 切换、`监控` 堆叠图（含双向负半轴、缺口、空态、禁用态、stale）、`服务` 列表（候选/无更新/资源列/整行链接）、`设置` 分区（策略抽屉、Stack 信息、归档/恢复、缺失删除入口）、离线只读快照、归档/缺失 Stack。
- 交互断言 MUST 覆盖分区路由、SSE 生命周期（切到设置或页面隐藏时关闭、回前台恢复）、监控禁用不建连、服务行跳转与设置保存刷新。
- 在宣告实现完成前，MUST 按仓库 UI 视觉证据门禁产出并绑定 owner-facing 视觉证据。

## Verification

### VER-SDS-001

- Method: Route contract tests (`parseRoute` / `href`) plus Storybook interaction test for tab clicks, deep links, back/forward and legacy URL.
- covers: `REQ-SDS-001`
- Pass condition: 默认 `服务` 分区；canonical URL 与三个分区 URL 正确解析与生成；显式 `/services` 别名落到同一分区；旧链接可用；切换不丢 Stack 上下文；服务树进入 Stack 落到默认分区。

### VER-SDS-002

- Method: Storybook desktop/mobile assertions and DOM inspection of shared header, meta cards, tab content ownership and topbar actions.
- covers: `REQ-SDS-002`
- Pass condition: 仅保留紧凑 hero 与既有 topbar 动作；4 张重复 meta 卡消失；Stack 信息只在设置分区；策略卡在设置、最近更新记录在服务、监控分区无配置或任务内容；无第四分区；移动端页头合同保持。

### VER-SDS-003

- Method: Aggregation unit tests for CPU/memory/network/disk/PIDs totals (including CPU > 100% and missing limits) plus Storybook summary assertions.
- covers: `REQ-SDS-003`
- Pass condition: 五项指标口径正确；CPU 求和可超过 100%；内存分母只汇总正数上限并在无上限时只显示已用；网络与磁盘方向及 PIDs 合计正确；摘要显示有数据/无数据服务数与 stale。

### VER-SDS-004

- Method: Chart data/geometry tests and Storybook visual assertions for stacked series, bidirectional zero baseline/negative half-axis, legend toggle, windows, tooltip, gaps and absence of lifecycle overlay.
- covers: `REQ-SDS-004`
- Pass condition: 每指标一张堆叠图且按 Service 分层；网络 RX 与磁盘 Read 在正半轴、TX 与 Write 在负半轴且各自堆叠；配色稳定、图例可切换、不聚合“其他”；窗口与实时/桶均值规则正确；tooltip 与缺口行为符合要求；无生命周期标记。

### VER-SDS-005

- Method: Backend API tests for Stack history/events (windows, invalid window 400, monitor disabled 409, SSE events), plus frontend stream lifecycle tests.
- covers: `REQ-SDS-005`
- Pass condition: 历史返回对齐 per-service 序列与总量；单条 Stack SSE 复用现有事件与采样 Hub；监控关闭返回 409 且前端不建连；服务/监控分区共享唯一连接，设置分区或隐藏时关闭，回前台恢复；窗口会话内保留；Service 接口无回归。

### VER-SDS-006

- Method: Storybook interaction tests for service list columns, version display and no-update label, row link, ordering, archived exclusion, live values and offline/disabled fallbacks.
- covers: `REQ-SDS-006`
- Pass condition: 列与顺序符合要求；候选与无更新展示复用现有组件与文案；资源列仅 CPU 与内存并随 SSE 更新；整行单一链接可键盘进入；无行内更新或重复详情按钮；归档服务不出现；监控关闭显示 `--`，离线监控启用时展示只读快照值。

### VER-SDS-007

- Method: Storybook interaction test for settings tab contents, policy drawer save/refresh, archive/restore/delete-missing flows and offline disabled states; API contract check for reused endpoints.
- covers: `REQ-SDS-007`
- Pass condition: 设置分区包含策略摘要与抽屉、只读 Stack 信息、归档/恢复与缺失删除入口；保存调用既有 settings API 并刷新；生命周期仍在 topbar；`/services` 入口保留；无新增 Stack 级默认项；离线写操作禁用。

### VER-SDS-008

- Method: Aggregation and empty-state unit tests plus Storybook states for missing samples, stopped services, stale threshold, disabled monitor and archived services.
- covers: `REQ-SDS-008`
- Pass condition: 缺失样本不按 0 计入、图表断线或留空、摘要显示无数据数量；stale 阈值正确；监控关闭显示禁用态且不建连、服务列显示 `--`；归档服务不计入且不显示。

### VER-SDS-009

- Method: Storybook plus route/API tests for archived and missing Stacks across three tabs, including missing-stack Services read-only rows.
- covers: `REQ-SDS-009`
- Pass condition: 归档 Stack 三分区可开、服务与监控只读、设置可编辑策略并提示归档期间不自动更新、提供恢复；缺失 Stack 监控无数据且不建 SSE、服务只读带缺失标记、设置含信息/归档恢复/永久删除；生命周期保持禁用。

### VER-SDS-010

- Method: Storybook tests for version 3 snapshot rendering, offline three-tab behavior, legacy snapshot rejection and no SSE offline, plus existing snapshot cache tests.
- covers: `REQ-SDS-010`
- Pass condition: 快照包含 stack、jobs、settings/policy 与监控快照；离线三分区展示只读内容与时间；写操作禁用且不建 SSE；旧版本快照安全失效。

### VER-SDS-011

- Method: Storybook responsive assertions at 320px / 393px / 960px / 1200px, light/dark theme entries, and shared reduced-motion CSS/theme tests.
- covers: `REQ-SDS-011`
- Pass condition: 三 tabs 单行无横向溢出；服务卡片行无横向滚动；监控 2 列摘要、折行工具栏、可用图例且双向图可读；浅色/深色主题入口与共享 reduced-motion 规则保持可用。

### VER-SDS-012

- Method: Storybook story inventory, play test run and visual evidence gate review.
- covers: `REQ-SDS-012`
- Pass condition: 列出的 Storybook 场景与交互断言存在且通过；owner-facing 视觉证据已产出、绑定并通过门禁。

## Related ADRs

- [ADR 0028: Stack 级资源监控由服务端聚合并通过单条 Stack SSE 推送](../../adr/0028-stack-resource-aggregation-sse.md)

## Visual Evidence

- source_type: `storybook_canvas`
  target_program: `mock-only`
  capture_scope: `element`
  requested_viewport: `1440x1000`
  viewport_strategy: `storybook-viewport`
  margin_policy: `trim_only`
  evidence_surface: `page`
  surface_selector: `#storybook-root`
  target_selector: `#storybook-root`
  sensitive_exclusion: `N/A`
  submission_gate: `approved`
  story_id_or_title: `Pages/StackDetailPage` / `RecentUpdateNavigationEvidence`
  state: `desktop services tab`
  evidence_note: `桌面端默认服务分区：紧凑 Stack hero、三 tabs、未归档服务列表（服务名、当前镜像 tag、CPU/内存、候选更新版本、状态）与最近更新记录；无重复 meta 卡。`
![Stack 详情页服务分区（桌面）](./assets/stack-detail-services-desktop.png)

- source_type: `storybook_canvas`
  target_program: `mock-only`
  capture_scope: `element`
  requested_viewport: `1440x1000`
  viewport_strategy: `storybook-viewport`
  margin_policy: `trim_only`
  evidence_surface: `page`
  surface_selector: `#storybook-root`
  target_selector: `#storybook-root`
  sensitive_exclusion: `N/A`
  submission_gate: `approved`
  story_id_or_title: `Pages/StackDetailPage` / `MonitoringEvidence`
  state: `desktop monitoring network bidirectional stacked chart`
  evidence_note: `桌面端监控分区网络指标：同一张带零轴与负半轴的堆叠面积图，RX 在正半轴、TX 在负半轴，各自按 Service 堆叠；包含五项摘要、时间窗与可切换图例。`
![Stack 详情页监控分区网络双向堆叠图（桌面）](./assets/stack-detail-monitoring-network-desktop.png)

- source_type: `storybook_canvas`
  target_program: `mock-only`
  capture_scope: `element`
  requested_viewport: `1440x1000`
  viewport_strategy: `storybook-viewport`
  margin_policy: `trim_only`
  evidence_surface: `page`
  surface_selector: `#storybook-root`
  target_selector: `#storybook-root`
  sensitive_exclusion: `N/A`
  submission_gate: `approved`
  story_id_or_title: `Pages/StackDetailPage` / `SettingsEvidence`
  state: `desktop settings tab`
  evidence_note: `桌面端设置分区：自动更新策略摘要卡与抽屉入口、服务策略动作明细、只读 Stack 信息卡（Stack ID、Compose 类型/文件、env file）与归档操作；生命周期动作保留在 topbar。`
![Stack 详情页设置分区（桌面）](./assets/stack-detail-settings-desktop.png)

- source_type: `storybook_canvas`
  target_program: `mock-only`
  capture_scope: `browser-viewport`
  requested_viewport: `393x852`
  viewport_strategy: `storybook-viewport`
  margin_policy: `trim_only`
  evidence_surface: `page`
  surface_selector: `#storybook-root`
  target_selector: `#storybook-root`
  sensitive_exclusion: `N/A`
  submission_gate: `approved`
  story_id_or_title: `Pages/StackDetailPage` / `MobileMonitoringLayout`
  state: `mobile monitoring summary`
  evidence_note: `移动端监控分区首屏：紧凑 hero、三 tabs 单行、监控摘要两列网格（CPU/内存首行）。`
![Stack 详情页监控分区摘要（移动端）](./assets/stack-detail-monitoring-mobile.png)

- source_type: `storybook_canvas`
  target_program: `mock-only`
  capture_scope: `browser-viewport`
  requested_viewport: `393x852`
  viewport_strategy: `storybook-viewport`
  margin_policy: `trim_only`
  evidence_surface: `page`
  surface_selector: `#storybook-root`
  target_selector: `#storybook-root`
  sensitive_exclusion: `N/A`
  submission_gate: `approved`
  story_id_or_title: `Pages/StackDetailPage` / `MobileMonitoringLayout`
  state: `mobile monitoring chart`
  evidence_note: `移动端监控分区图表：指标工具栏折行、时间窗与堆叠面积图、按 Service 图例。`
![Stack 详情页监控分区图表（移动端）](./assets/stack-detail-monitoring-mobile-chart.png)

## References

- `./IMPLEMENTATION.md`
- `./HISTORY.md`
- [服务详情页七子页信息架构升级](../service-detail-subpages/SPEC.md)
- [服务资源监控（SSE 实时推送 + 历史持久化 + 图表）](../service-resource-monitoring-sse/SPEC.md)
- [详情页双侧栏与 Stack→Service 树导航](../detail-route-service-navigation/SPEC.md)
