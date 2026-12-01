# 规格（Spec）总览

本目录用于管理工作项的**规格与追踪**：记录范围、验收标准、任务清单与状态，作为交付依据；实现与验证应以对应 `SPEC.md` 为准。

> Legacy compatibility: historical entries in `docs/plan/**/PLAN.md` are kept as references. New entries must be created under `docs/specs/**/SPEC.md`.

## Canonical Topic Specs

| Topic | Lifecycle | Implementation | Spec | Successor |
| --- | --- | --- | --- | --- |
| Auto-update candidate settlement | 已完成 | candidate lifecycle, policy re-evaluation, conservative migration and compatibility projections complete | `auto-update-candidate-settlement/SPEC.md` | - |
| PR label release identity | superseded | historical label-driven workflow retained for context | `docs/adr/0008-pr-label-release-identity.md` | `docs/adr/0015-manual-version-release-delivery.md` |
| Manual Version Release Delivery | active | single target input; final-Release allocation, preflight and publication from merged main | `release-channel-promotion/SPEC.md` | - |
| Workflow failure notification | 已完成 | expected-success workflow failure sidecar and Release-specific routing complete | `workflow-failure-notification/SPEC.md` | - |
| Update rollback diagnostics | active | not started | `update-rollback-diagnostics/SPEC.md` | - |
| Selected-version service updates | active | behavior, API, updater, UI, controlled Compose/cron acceptance and screenshot evidence complete; Tier 3 PR convergence pending | `selected-version-service-updates/SPEC.md` | - |
| Service accepted state consistency | active | not started | `service-accepted-state-consistency/SPEC.md` | - |
| Brand media variants | active | dark/light posters delivered; social variants pending | `brand-media-variants/SPEC.md` | - |
| CI duration optimization | superseded | historical candidate/readiness contract retained for context | `ci-duration-optimization/SPEC.md` | `docs/adr/0008-pr-label-release-identity.md` |
| Server-owned self-checks | active | implementation and validation complete: server startup/periodic self-checks, non-blocking web entry, scoped core impacts and cross-tab diagnostic deduplication | `server-owned-self-checks/SPEC.md` | - |
| Cleanup snapshot-first interaction | active | not started | `cleanup-snapshot-first-interaction/SPEC.md` | - |
| GHCR webhook package routing | active | backend + tests complete; runtime rollout pending | `ghcr-webhook-package-routing/SPEC.md` | - |

## 快速新增一个规格

1. 选择稳定、唯一的 kebab-case topic slug。
2. 新建目录：`docs/specs/<topic>/`。
3. 在目录下创建 `SPEC.md`、`IMPLEMENTATION.md` 与 `HISTORY.md`。
4. 在 Canonical Topic Specs 表中新增一行。

## 状态（Status）说明

仅允许以下状态值：

- `待设计`
- `待实现`
- `跳过`
- `部分完成（x/y）`
- `已完成`
- `作废`
- `重新设计（#<id>）`

## Index（固定表格）

| ID   | Title | Status | Spec | Last | Notes |
|-----:|-------|--------|------|------|-------|
| auto-update-candidate-settlement | Dockrev：自动更新候选收敛与发布边界 | 已完成 | `auto-update-candidate-settlement/SPEC.md` | 2026-09-16 | 候选 settlement、策略重评估、保守迁移和兼容投影已实现；关联 ADR 0011 |
| async-data-continuity | Dockrev：异步数据连续性与加载反馈 | active | `async-data-continuity/SPEC.md` | 2026-08-19 | fast-track（统一骨架、延迟遮罩、错误重试与 fresh snapshot v2 合同） |
| ci-duration-optimization | Dockrev：CI 时长优化与事件驱动发布就绪 | superseded | `ci-duration-optimization/SPEC.md` | 2026-09-03 | successor: ADR 0008; candidate/readiness/FIFO contract is historical |
| release-channel-promotion | Dockrev：Manual Version Release Delivery | active | `release-channel-promotion/SPEC.md` | 2026-09-29 | one `target` decision; final-Release baseline; prerelease lineage; publication and retry from merged main |
| theme-preference-controls | Dockrev：三态主题偏好与响应式入口 | active | `theme-preference-controls/SPEC.md` | 2026-08-14 | fast-track（system/light/dark、AppShell 桌面侧栏、移动 Settings、Storybook 与 ui_demo 证据） |
| unified-page-context-navigation | Dockrev：统一页面内导航 | active | `unified-page-context-navigation/SPEC.md` | 2026-09-04 | fast-track（单一 AppShell 侧栏、页面内上下文导航、移动抽屉与服务树） |
| 5dnjc | Dockrev：任务日志实时输出与事件可见性 | active | `5dnjc-job-live-output-event-visibility/SPEC.md` | 2026-08-03 | fast-track（无持久化 job_live_log SSE、命令摘要去重、EVEN 默认隐藏与浏览器偏好） |
| 9cq2a | Dockrev：服务详情操作下拉与生命周期任务 | active | `9cq2a-service-lifecycle-actions/SPEC.md` | 2026-07-30 | fast-track（服务级 lifecycle queue、split dropdown、页头服务名与 Storybook evidence） |
| service-lifecycle-observability | Dockrev：服务生命周期可观测性 | active | `service-lifecycle-observability/SPEC.md` | 2026-08-27 | fast-track（持久生命周期账本、Engine events observer、图表标注与系统日志行） |
| 8m2dp | Dockrev：GitHub Pages 公共 Web Demo（/demo/）正式化 | superseded | `8m2dp-pages-public-demo/SPEC.md` | 2026-07-13 | 由 `d3m0a-standalone-demo-site/SPEC.md` 取代 |
| d3m0a | Dockrev：独立 Web Demo 站点（build-time 版本 + mock Inspector） | active | `d3m0a-standalone-demo-site/SPEC.md` | 2026-11-25 | `/demo/` 方案作废；独立站点、构建期版本、URL-first 场景、Release 驱动 EdgeOne 发布 |
| c2r2u | Dockrev：详情页双侧栏与 Stack→Service 树导航 | superseded | `c2r2u-detail-route-service-navigation/SPEC.md` | 2026-09-04 | successor: `unified-page-context-navigation/SPEC.md`；保留详情树行为与历史证据 |
| r8kpa | Dockrev：Web PWA 离线壳、更新提示与分级缓存 | 部分完成（5/6） | `r8kpa-web-pwa-offline-shell/SPEC.md` | 2026-07-12 | fast-track（PWA shell + update prompt + readonly snapshot cache 已收口；service history 纳入 fresh snapshot read model） |
| 8hewd | Dockrev：概览发现异常详情改为点击弹窗并消除双 tooltip | 已完成 | `8hewd-overview-discovery-error-detail-dialog/SPEC.md` | 2026-04-05 | fast-track（shared dialog primitive + overview discovery dialog + storybook evidence） |
| hb4cp | Dockrev：服务详情页手动回滚到升级前版本 | 已完成 | `hb4cp-service-manual-rollback/SPEC.md` | 2026-04-12 | fast-track（PR #201 merge-ready；2026-04-12 follow-up fixes rollback target stale disable race, adds diagnostics logs, and refresh-race Storybook evidence） |
| qynjg | Dockrev：Docker Prune 清理控制台 | 已完成 | `qynjg-docker-prune-cleanup-console/SPEC.md` | 2026-07-07 | fast-track（cleanup scan/apply + cleanup console + storybook + visual evidence + review-loop；2026-07-07 新增 scan-runs SSE 流式重扫与旧缓存弱加载态） |
| 48mh8 | Dockrev：Release Snapshot Queue 对齐与 #176 补发 | 作废 | `48mh8-release-snapshot-queue-alignment/SPEC.md` | 2026-03-23 | superseded by ADR 0008 |
| 6uwgs | Dockrev：服务镜像外链与代码仓库字段 | 已完成 | `6uwgs-service-image-links-and-repo-url/SPEC.md` | 2026-03-23 | fast-track（repoUrl 持久化 + inference API + services/detail/overview registry+repo icons + storybook/browser coverage） |
| 2m9ge | Dockrev：repoUrl 自动回填与历史空值修复 | 已完成 | `2m9ge-repo-url-auto-backfill/SPEC.md` | 2026-03-26 | follow-up（startup/discovery backfill + repo_url_auto_disabled semantics） |
| yt22e | Dockrev：Release Queue Override 收口硬化 | 作废 | `yt22e-release-queue-override-comment-hardening/SPEC.md` | 2026-03-30 | superseded by ADR 0008 |
| taauj | Dockrev：Release Tag 预创建与发布完成态合同 | 作废 | `taauj-release-api-tag-publish-contract/SPEC.md` | 2026-04-05 | superseded by ADR 0008 |
| q3nyf | Dockrev：Release Queue 线上恢复与历史补账执行 | 作废 | `q3nyf-release-queue-live-recovery/SPEC.md` | 2026-04-05 | superseded by ADR 0008; no historical backfill |
| jkqsv | Dockrev：GitHub Release latest 指针对齐 publication ledger | 已完成 | `jkqsv-release-latest-pointer-fix/SPEC.md` | 2026-04-03 | follow-up（release-action makeLatest wired to publish_latest so backfilled stable releases can explicitly advance GitHub latest without letting older reruns steal it） |
| 2hnkx | Dockrev：更新候选跨版本发现次数标记 | 已完成 | `2hnkx-new-version-discovery-count/SPEC.md` | 2026-03-25 | fast-track（PR #170 merged；2026-03-20 follow-up fixes visible-version counting、backfill semantics、unresolved-history normalization、and DB/API stack-path parity；PR #176 collapses repeated unresolved alias history by visible label and keeps live/timeline alias identity in sync；2026-03-23 follow-up aligns timeline currentRunning version with stack snapshot inference；2026-03-24 follow-up prevents older unresolved `latest` baselines from leaking into current stable-baseline count/timeline；currentCandidate + history normalization now use snapshot-first / notification-fallback with exact notification provenance matching, and settled fallback only rewrites unresolved/floating candidates while keeping pinned suffix candidates distinct；2026-03-25 follow-up disallows legacy `currentDigest=''` alias history from matching once the live service already has a known current digest, even if the visible current tag still reads `latest`, while preserving exact fallback for digest-pinned current baselines） |
| 745rw | Dockrev：标签页恢复后自动补拉更新候选 | 已完成 | `745rw-resume-refresh-update-candidates/SPEC.md` | 2026-03-15 | fast-track（resume refresh hook + review fixes + local browser smoke passed on Overview / Services / ServiceDetail） |
| kv9pg | Dockrev：quality-gates 最终版对齐（merge queue + 条件 review + required checks） | 作废 | `kv9pg-quality-gates-final-alignment/SPEC.md` | 2026-03-11 | superseded by the PR-only required-check contract |
| s4fqf | Dockrev：新版本通知事件驱动收敛 + 显式版本结果兜底 | 已完成 | `s4fqf-new-version-notify-event-settle-explicit-version/SPEC.md` | 2026-03-12 | fast-track |
| np5fm | Dockrev：Supervisor 自我升级页低拥挤度重构 | 已完成 | `np5fm-supervisor-roomier-layout/SPEC.md` | 2026-03-12 | fast-track（PR #160；visual evidence + copy UX + review fixes） |
| 99egq | Dockrev：显式 tag 驱动的 Update 契约 | 已完成 | `99egq-explicit-update-tag-contract/SPEC.md` | 2026-03-11 | fast-track（撤销 #162 的 semver raw fallback；统一 explicit targetTag + pullTags） |
| xyma9 | Dockrev：非 service update 的 semver pull 保留 OCI 原始 tag 并回退无 v 变体 | 重新设计（#99egq） | `xyma9-semver-pull-raw-tag-fallback/SPEC.md` | 2026-03-11 | superseded by explicit target contract |
| ufxaq | Dockrev：Update Job Docker 凭据透传桥接 | 已完成 | `ufxaq-update-job-docker-auth-bridge/SPEC.md` | 2026-03-10 | fast-track（update job Docker auth bridge + private registry docs sync） |
| 6epk6 | Dockrev：Popover 局部刷新边界收敛 + Snapshot 并发调整 | 已完成 | `6epk6-popover-local-refresh-snapshot-concurrency/SPEC.md` | 2026-03-10 | fast-track |
| bvxtm | Dockrev：Supervisor 暗色主题修复 + 同源主题偏好共享 | 已完成 | `bvxtm-supervisor-dark-theme-same-origin-share/SPEC.md` | 2026-03-09 | fast-track（PR #156；cargo test + browser smoke） |
| qh4zx | Dockrev：新版本通知等待解析收敛 + 单服务正文瘦身 | 已完成 | `qh4zx-new-version-notify-settle-and-copy/SPEC.md` | 2026-03-09 | fast-track（PR #159） |
| 4n5vr | Dockrev：新版本通知记录表去重 + 通知内版本号展示 | 已完成 | `4n5vr-new-version-notification-records/SPEC.md` | 2026-03-09 | fast-track（notification record table + display tag version copy + review fixes + main sync） |
| mmffn | Dockrev：聚合更新自升级保护 | 已完成 | `mmffn-dockrev-aggregate-self-upgrade-guard/SPEC.md` | 2026-03-09 | fast-track（aggregate guard: dockrev 改走 supervisor，自身不参与 all/stack update；cargo/web/storybook 回归通过） |
| e3f83 | Dockrev：GHCR Webhook 收件箱 SSE 实时更新 | 已完成 | `e3f83-ghcr-webhook-inbox-sse/SPEC.md` | 2026-03-09 | fast-track（delivery SSE + inbox auto refresh） |
| upjqw | Dockrev：更新后本地 Compose Tag 稳定化，消除手动 `docker compose up -d` 回退 | 已完成 | `upjqw-compose-tag-stability/SPEC.md` | 2026-03-08 | fast-track（普通更新 + supervisor 自升级稳定 tag，避免手工 up 回退） |
| uupfm | Dockrev：更新完成后状态自动收敛 | 已验证 | `uupfm-update-status-settle-after-finish/SPEC.md` | 2026-03-08 | fast-track（后端状态收敛 + 前端终态定向刷新） |
| mvjy8 | Dockrev：服务端模块拆分 + GitHub-hosted 官方环境验收 | 已实现 | `mvjy8-server-module-decomposition-testbox-gate/SPEC.md` | 2026-03-08 | fast-track（server decomposition + hosted deploy smoke + official CI regressions） |
| myy3w | Dockrev：Settings 空 Public Base URL 当前地址建议气泡 | 已完成 | `myy3w-settings-public-base-url-suggest/SPEC.md` | 2026-03-07 | fast-track（当前页面根地址建议气泡 + localStorage 拒绝偏好 + storybook 覆盖，PR #145） |
| qh1dx | Dockrev：Forward Auth 项目鉴权 + 部署文档补齐 | 已完成 | `qh1dx-forward-auth-project-authz-and-deploy-docs/SPEC.md` | 2026-03-08 | fast-track（review-loop 收敛 + 鉴权/部署文档补齐） |
| 6rpkt | Dockrev：Forward Auth 透明透传边界修补 | 已完成 | `6rpkt-forward-auth-transparent-boundary-repair/SPEC.md` | 2026-03-08 | fast-track（follow-up to #qh1dx；PR #149；checks 明确） |
| appaf | Dockrev：shadcn/ui 全量对齐与 Storybook Docs/Stories 补齐 | 已完成 | `appaf-shadcn-ui-alignment-storybook/SPEC.md` | 2026-03-07 | fast-track（PR #147；checks 通过；review-loop 无阻塞） |
| b67fg | Dockrev：GitHub Pages 合并发布文档站与 Storybook | 已完成 | `b67fg-pages-storybook-entry/SPEC.md` | 2026-03-07 | fast-track（Pages 并行构建 + docs Storybook 入口 + redirect bridge） |
| z3mw5 | Dockrev：GHCR Webhook 命中服务检查优先，零命中回退 Discovery | 已完成 | `z3mw5-ghcr-webhook-service-check/SPEC.md` | 2026-12-01 | fast-track（webhook check-first + fallback discovery + webhook notify + review-loop hardening）；target resolution superseded by `ghcr-webhook-package-routing/SPEC.md` |
| pv9vc | Dockrev：更新按钮跨路由返回后保留运行态 | 已完成 | `pv9vc-update-button-route-return-spin/SPEC.md` | 2026-03-07 | fast-track（follow-up to #q6x2g：AppShell 级共享 tracker + browser back 回归 + storybook tests 通过） |
| p2n8k | Dockrev：通知事件开关 + 新版本发现通知 + GHCR Webhook 异常通知 | 已完成 | `p2n8k-notification-event-switches-and-new-alerts/SPEC.md` | 2026-03-06 | fast-track（spec-sync: clippy refactor + 用户文案去 jobId + 新版本/巡检摘要直出服务与仓库名 + 巡检文案移除打开设置 + Telegram 标题后详情超链接） |
| keynr | Dockrev：设置页新增 Cron 定时任务（定期检查更新 + Webhook 巡查）+ /queue 模块名修正 | 已完成 | `keynr-settings-scheduled-cron-tasks/SPEC.md` | 2026-03-05 | fast-track |
| tqeph | Dockrev：GHCR 维护页项目标题链接与 Webhook 快捷入口 | 已完成 | `tqeph-ghcr-webhook-registry-links/SPEC.md` | 2026-03-05 | fast-track（标题外链 + webhook 快捷入口 + story 覆盖） |
| 7cbvf | Dockrev：任务类型/作用域标签间距修复（全站统一 6px） | 已完成 | `7cbvf-job-tag-spacing/SPEC.md` | 2026-03-05 | fast-track（Queue/JobDetail 标签容器统一 + 6px gap） |
| gr3cs | Dockrev：通知渠道独立测试按钮与气泡结果可视化 | 已完成 | `gr3cs-notification-channel-test-bubbles/SPEC.md` | 2026-03-04 | fast-track（分渠道测试 + 常驻步骤气泡） |
| 7ruev | Dockrev：更新进行中按钮可点击直达任务详情 | 已完成 | `7ruev-update-running-button-job-link/SPEC.md` | 2026-03-04 | fast-track（活跃态按钮可点击直达 /queue/:jobId） |
| mzqkx | Dockrev：发布流程补齐 Channel 显式选择（PR + Label） | superseded | `mzqkx-release-channel-selection/SPEC.md` | 2026-09-11 | successor: `release-channel-promotion/SPEC.md`; historical stable/rc-only contract |
| dvxvx | Dockrev：检查更新并行提升到 7（registry per-host 维持 5） | 已完成 | `dvxvx-check-parallelism-7-registry-5/SPEC.md` | 2026-03-04 | fast-track（check=7, registry=5） |
| fmcxc | Dockrev：版本推测扫描提速（保守过滤） | 已完成 | `fmcxc-snapshot-scan-conservative-filter/SPEC.md` | 2026-03-04 | fast-track |
| b5tcx | Dockrev：概览卡片运行任务整行背景进度条（慢速流光） | 已完成 | `b5tcx-overview-running-row-progress-bg/SPEC.md` | 2026-03-03 | fast-track（overview running 行 subtle 背景进度 + 慢速流光） |
| ttq9u | Dockrev：Supervisor 自升级 dry-run/apply 按钮运行态修复（禁用 + spin） | 已完成 | `ttq9u-supervisor-self-upgrade-running-buttons/SPEC.md` | 2026-03-03 | fast-track（running 禁用 dry/apply，按 request.mode 显示 spinner） |
| rxcb6 | Dockrev：Telegram 群组支持与 Bot Token 脱敏改造 | 已完成 | `rxcb6-telegram-group-token-mask/SPEC.md` | 2026-03-03 | fast-track（群组 chatId 明文 + token 不回传 + 圆点掩码 + review-loop 收敛） |
| xg3dj | Dockrev：概览卡片任务列表增强（运行中/排队展示 + 补齐 + 直达详情） | 已完成 | `xg3dj-overview-card-job-list/SPEC.md` | 2026-03-03 | fast-track（5/10 动态上限 + jobs SSE 实时刷新 + 点击直达详情） |
| kbz3z | Dockrev：服务资源监控（SSE 实时推送 + 图表 + 历史持久化） | active | `kbz3z-service-resource-monitoring-sse/SPEC.md` | 2026-07-26 | fast-track（settings 开关/频率 + history + service detail SSE+SVG 图表；2026-07-26 修复超时 CLI 子进程残留，实时/历史采样共享 Engine 保护器并增加全局限流、熔断和退避） |
| q6x2g | Dockrev：执行更新按钮绑定任务运行态（Spin） | 已完成 | `q6x2g-update-action-button-spin/SPEC.md` | 2026-03-02 | fast-track（all/stack/service 按钮按任务态显示 spinner） |
| gh58m | Dockrev：全站任务展示优先人可读名称 | 已完成 | `gh58m-queue-readable-task-name/SPEC.md` | 2026-03-02 | fast-track（scope/type tag 与 type 颜色区分，PR #116 补图 spec-sync） |
| x2n6v | Dockrev：GHCR 状态同步（全量 + 单仓库）与队列并发可视 | 已完成 | `x2n6v-ghcr-sync-all-and-repo/SPEC.md` | 2026-03-03 | fast-track（sync-all/sync-repo + 并发与去重） |
| dk4dd | Dockrev：GHCR Webhook 注册维护专页（Settings 预览 + 专页维护） | 已实现，待 PR 收敛 | `dk4dd-ghcr-webhook-registry-maintenance/SPEC.md` | 2026-03-02 | fast-track（服务端筛选分页与有界刷新） |
| m3tq9 | Dockrev：Service Update 禁止版本号反推 tag，改为显式 targetTag | 已完成 | `m3tq9-service-update-explicit-target-tag/SPEC.md` | 2026-03-02 | fast-track |
| ffgt4 | Dockrev：Supervisor 自我升级页补齐版本 / 开源仓库 / 开发者信息 | 已完成 | `ffgt4-supervisor-self-upgrade-meta/SPEC.md` | 2026-03-02 | fast-track |
| 69hb2 | Dockrev：修复 Update Job 失败误报成功 + 幂等步骤重试 | 已完成 | `69hb2-update-job-idempotent-retry/SPEC.md` | 2026-03-01 | fast-track |
| stt9n | Dockrev：状态点升级为 Iconify（全站） | 已完成 | `stt9n-status-dot-iconify/SPEC.md` | 2026-03-01 | fast-track |
| b7rad | Dockrev：版本异常标记 + 自动路径跳过（latest 回退场景） | 已完成 | `b7rad-version-anomaly-marker-auto-skip/SPEC.md` | 2026-03-01 | fast-track |
| p7k2m | Dockrev：GHCR Repos 区域 Inbox 入口 + Webhook Delivery 记录页 | 已完成 | `p7k2m-ghcr-webhook-inbox/SPEC.md` | 2026-03-02 | fast-track（状态/响应码筛选重构） |
| xc4az | Dockrev：版本推测任务内进度修复 + running/queued 标签语义区分 | 已完成 | `xc4az-version-inference-task-progress-and-running-pill/SPEC.md` | 2026-02-28 | fast-track |
| c6j2k | Dockrev：版本列推测 pending 统一为加载中（弱化样式对齐候选） | 已完成 | `c6j2k-inference-pending-loading/SPEC.md` | 2026-03-01 | fast-track |
| 83jm7 | Dockrev：候选版本首屏预取加载态（修复 latest 悬浮后才加载） | 已完成 | `83jm7-prefetch-candidate-loading-before-hover/SPEC.md` | 2026-02-28 | fast-track（lint/build/storybook 回归通过） |
| g5m9c | Dockrev：GHCR Webhook 自动任务化 + 队列可见 + SSE 进度 + 24h 巡检 | 已完成 | `g5m9c-ghcr-webhook-jobization/SPEC.md` | 2026-02-28 | backend+web+tests |
| xu4ew | Dockrev：GHCR 仓库选择器可用性增强（排序/搜索/筛选/拖动批量切换） | 已完成 | `xu4ew-settings-ghcr-picker-ux/SPEC.md` | 2026-02-27 | fast-track |
| r7ggb | Dockrev：pending 时候选版本可见性修复 | 重新设计（#c6j2k） | `r7ggb-pending-candidate-version-visibility/SPEC.md` | 2026-03-01 | superseded by #c6j2k |
| af32v | Dockrev：UI 主题重构（UI UX Pro Max，稳健增强） | 已完成 | `af32v-ui-retheme-uipro-max/SPEC.md` | 2026-02-27 | fast-track |
| t9x88 | Dockrev：移除侧栏 Compose 区块并迁移到服务详情页 | 已完成 | `t9x88-remove-sidebar-compose-move-to-detail/SPEC.md` | 2026-02-27 | Fast-track，PR #97 |
| dc2gg | Dockrev：Settings GHCR「解析并添加」加载反馈优化 | 已完成 | `dc2gg-settings-ghcr-resolve-loading/SPEC.md` | 2026-02-27 | fast-track，PR #101 |
| xscqa | Dockrev：Supervisor 回滚按钮二次确认（气泡确认） | 已完成 | `xscqa-supervisor-rollback-popconfirm/SPEC.md` | 2026-02-27 | fast-track |
| 4ae3k | Dockrev Supervisor：日志 operation 分组 Tabs | 已完成 | `4ae3k-supervisor-log-ops-tabs/SPEC.md` | 2026-02-27 | Fast-track |
| wczjc | Dockrev：版本推测收敛（digest snapshot 单数据源，功能不减） | 已完成 | `wczjc-version-inference-convergence/SPEC.md` | 2026-02-26 | Fast-track |
| hryg9 | Dockrev：Rspress 完整文档站（中英双语 + Pages） | 已完成 | `hryg9-rspress-docs-site/SPEC.md` | 2026-02-26 | normal flow |
| s9w2h | Dockrev：Settings 自动保存串行化 + GHCR 错误归因 + PAT 预校验 | 已完成 | `s9w2h-settings-autosave-ghcr-error-alignment/SPEC.md` | 2026-02-26 | Storybook 已验证 PAT 预校验 |
| xqqkh | Dockrev：缓存未命中时列表版本显示加载态 | 已完成 | `xqqkh-snapshot-pending-loading-state/SPEC.md` | 2026-02-26 | Fast-track |
| n2pw5 | Dockrev：进度条全局平滑（420ms） | 已完成 | `n2pw5-progress-bar-smoothing/SPEC.md` | 2026-03-04 | PR #94（review-loop Round 2 修复完成；lint/build/build-storybook/test-storybook 通过） |
| e8kzr | Dockrev：版本推测可观测性与缓存状态补齐 | 已完成 | `e8kzr-version-inference-observability/SPEC.md` | 2026-02-25 | Normal flow |
| yhngp | Dockrev：固定 5 并行检查 + 双层任务进度 | 已完成 | `yhngp-check-parallel-dual-progress/SPEC.md` | 2026-02-24 | PR #90（checks 通过，review-loop 无 P0/P1 阻塞） |
| kdapc | Dockrev：版本推测采集解耦 + 缓存门控 + 前端就绪等待 | 已实现 | `kdapc-version-inference-decouple/SPEC.md` | 2026-02-24 | Fast-track |
| jjnz5 | Dockrev: 接入 UI UX Pro Max（Codex 团队共享） | 已完成 | `jjnz5-uipro-codex-integration/SPEC.md` | 2026-02-24 | PR #88 |
| saqkf | Dockrev：GHCR 添加 Repo 弹窗加宽 + 镜像/部署筛选 | 已完成 | `saqkf-ghcr-picker-width-linked-filters/SPEC.md` | 2026-03-19 | fast-track（GHCR linked/deployed metadata + picker scope filter + review-loop fixes） |
| wpnmt | Dockrev：digest-only 镜像引用解析与 Discovery 临时 override 回退 | 已完成 | `wpnmt-digest-only-image-ref-discovery-fallback/SPEC.md` | 2026-03-21 | fast-track |
| 8xt2t | Dockrev：运行态版本漂移自动发现（runtime diff scan + SSE） | 已完成 | `8xt2t-runtime-drift-scan-sse/SPEC.md` | 2026-06-09 | migrated from legacy plan; moving-tag runtime image ID fallback |
| 5umc8 | Dockrev：发现次数气泡改为版本时间线 | 已完成 | `5umc8-discovery-count-timeline/SPEC.md` | 2026-04-10 | fast-track（runtime startedAt 真相源 + discovery timeline lazy API + shared hover-pin popover；PR #176 restores count/timeline parity for repeated unresolved alias history and live alias dedupe；2026-03-31 修复紧凑 badge 锚点回归并刷新视觉证据；2026-04-10 回滚 release-drawer 引入的双 trigger 回归，恢复单一可见标记） |
| tvat2 | Dockrev：修复 Update Job 回滚后的 digest 摘要与健康进度误报 | 已完成 | `tvat2-update-job-rollback-digest-contract/SPEC.md` | 2026-03-25 | fast-track（PR #183；backend contract + tests + storybook rollback evidence） |
| 6mqve | Dockrev：概览页发现异常卡片可读性重构 | 已完成 | `6mqve-overview-discovery-card-readability/SPEC.md` | 2026-03-27 | fast-track（lint/build/test-storybook + storybook evidence） |
| qnq3w | Dockrev：Release Publication 对齐 latest 与 publication ledger | 已完成 | `qnq3w-release-publication-latest-pr-comment/SPEC.md` | 2026-03-28 | fast-track（publication ledger + latest pointer + self-test/README sync；source-PR release comment 子合同已废止） |
| 89ctg | Dockrev：更新按钮整页刷新后恢复运行态 | 已完成 | `89ctg-update-button-refresh-spinner-recovery/SPEC.md` | 2026-03-30 | fast-track（provider hydration + hydration regression tests + storybook visual evidence） |
| uzn7t | Dockrev：顶部用户信息入口弹层 | 已完成 | `uzn7t-topbar-user-identity-popover/SPEC.md` | 2026-04-05 | fast-track（PR #202；implementation + storybook + visual evidence + review-loop completed） |
| htwyp | Dockrev：Cleanup 顶部按钮图标与估算兜底收口 | 已完成 | `htwyp-cleanup-estimate-fallback-and-topbar-icons/SPEC.md` | 2026-04-07 | fast-track（PR #205 released as 0.39.3；2026-04-07 follow-up hardens runtime estimate fallbacks so Cleanup no longer stalls on unknown sizes when daemon metadata is missing） |
| 4fhgd | Dockrev：版本发现时间线联动 GitHub Releases 抽屉 | 已完成 | `4fhgd-github-release-drawer/SPEC.md` | 2026-04-10 | fast-track（service-scoped GitHub releases API + URL-driven drawer + locate window=50 + shadcn drawer/scroll-area + review-loop fixes；2026-04-10 收窄前端入口：badge 保持时间线入口，Releases 抽屉仅由时间线版本项打开） |
| 57jzh | Dockrev：全仓大文件治理与预算守门 | 已完成 | `57jzh-large-file-governance/SPEC.md` | 2026-04-10 | fast-track（implementation + budget gate + full validation + storybook visual evidence + review proof；PR #208） |
| dh3i9 | Dockrev：EdgeOne Origin Timeout Hardening | 待实现 | `dh3i9-edgeone-origin-timeout-hardening/SPEC.md` | 2026-06-26 | fast-track（cleanup/deploy snapshot reads + digest/release timeout hardening + SSE heartbeat） |
| x4edr | Dockrev：OctoRill 更新日志来源与发布抽屉视图切换 | active | `x4edr-octorill-release-notes-provider/SPEC.md` | 2026-07-07 | fast-track（OctoRill release notes provider + Settings 配置 + release drawer 视图切换 + Storybook 视觉证据） |
| ey4ar | Dockrev：服务详情页六子页信息架构升级 | active | `ey4ar-service-detail-subpages/SPEC.md` | 2026-07-12 | fast-track（service detail route-backed overview/history/monitoring/backup/logs/settings subpages + Storybook evidence） |
| b3fhv | Dockrev：任务结果原因摘要与气泡详情 | 已实现 | `b3fhv-task-result-reason-popover/SPEC.md` | 2026-06-29 | fast-track（resultReason API contract + queue/detail/recent updates reason preview + popover detail + storybook visual evidence + review clean） |
| hw3pb | Dockrev：Cleanup apply 指纹稳定化与 stale 诊断补强 | 已完成 | `hw3pb-cleanup-apply-fingerprint-stability/SPEC.md` | 2026-04-11 | fast-track（implementation + cleanup tests + local browser proof + stale diagnostics） |
| d2u78 | Dockrev：Cleanup 顶部按钮 loading 态去重与语义收口 | 已完成 | `d2u78-cleanup-top-action-loading-clarity/SPEC.md` | 2026-04-11 | fast-track（PR #206 follow-up；cleanup top actions loading affordance + storybook evidence + web validation） |
| hw3pb | Dockrev：Cleanup apply 指纹稳定化与 stale 诊断补强 | 已完成 | `hw3pb-cleanup-apply-fingerprint-stability/SPEC.md` | 2026-04-11 | fast-track（implementation + cleanup tests + local browser proof + stale diagnostics + shared-testbox cleanup proof script） |
| hps4f | Dockrev：服务页接管运维大盘，概览页改为 Homepage 兼容导航页 | 已完成 | `hps4f-overview-homepage-nav/SPEC.md` | 2026-07-15 | fast-track（page role swap + homepage metadata + Homepage-like v2 navigation + resource overview metrics + audit repair for density/a11y/contrast/icons/motion + visual evidence；shared resource overview window contract aligned to `3m/1h/24h`） |
| v3g2q | Dockrev：批量更新可见范围与实际提交范围对齐 | 已完成 | `v3g2q-batch-update-visibility-alignment/SPEC.md` | 2026-04-18 | fast-track（CTA/确认框/预览/提交对齐 + same-tag digest-only 可见性） |
| xyy72 | Dockrev：自动部署策略配置器 | active | `xyy72-auto-deploy-policy-configurator/SPEC.md` | 2026-04-30 | fast-track（auto policy model + Service/Stack UI + Storybook visual evidence） |
| ttfyf | Dockrev：更新确认弹窗信息收敛 | 已实现 | `ttfyf-update-confirm-information-convergence/SPEC.md` | 2026-05-05 | fast-track（单服务确认与聚合预览组件边界收敛） |
| r4t8k | Dockrev：服务详情可编辑原始 Compose Tag | active | `r4t8k-service-compose-tag-editor/SPEC.md` | 2026-05-06 | fast-track（Service detail tag editor + compose file patch + lazy suggestions） |
| sxcmc | Dockrev：服务保护设置补全备份目标直选与备份说明 | 已完成 | `sxcmc-service-backup-target-selector/SPEC.md` | 2026-06-29 | fast-track（service backup-target API + service backup records API + Service detail backup tab + Storybook evidence） |
| 2jhm2 | Dockrev：AppShell 左侧导航折叠与图标化 | superseded | `2jhm2-app-shell-sidebar-collapse-icons/SPEC.md` | 2026-09-04 | successor: `unified-page-context-navigation/SPEC.md`；折叠偏好合同由单栏壳层替代 |
| tgc9m | Dockrev：Telegram 内容相关动态卡片通知 | 已实现 | `tgc9m-telegram-dynamic-notification-cards/SPEC.md` | 2026-07-05 | fast-track（dynamic Telegram PNG cards + sendPhoto delivery + disabled text link previews + visual evidence） |
| 7xt5t | Dockrev：Jobs 队列领取索引与慢告警 | active | `7xt5t-job-queue-claim-performance/SPEC.md` | 2026-07-24 | 已实现，待 PR；fast-track（复合索引 + 限频慢领取 WARN） |
| 5xeat | Dockrev：任务历史保留期与游标分页 | active | `5xeat-job-history-retention-pagination/SPEC.md` | 2026-07-25 | fast-track（101 SQLite 增长治理 + Docker stats 部分成功 + jobs cursor） |
| puwpx | Dockrev：服务树上下文快捷操作 | active | `puwpx-service-tree-context-actions/SPEC.md` | 2026-08-01 | fast-track（Stack/Service ContextMenu + stack lifecycle queue + Storybook/ui_demo evidence） |
| ci-duration-optimization | Dockrev CI 时长优化与同 SHA 发布门禁 | superseded | `ci-duration-optimization/SPEC.md` | 2026-09-01 | successor: ADR 0008; old readiness contract retained as history |
| cleanup-snapshot-first-interaction | Dockrev：Cleanup 快照优先与即时确认弹窗 | active | `cleanup-snapshot-first-interaction/SPEC.md` | - | 需求已冻结；快照优先加载、发现态、前台自动刷新与扫描期间 apply 准入待实现 |
| notification-inbox-pwa-badge | Dockrev：通知收件箱与 PWA Badge | active | `notification-inbox-pwa-badge/SPEC.md` | 2026-09-26 | 需求已对齐；服务端未读数、Push 可选、前台同步与关闭 PWA 边界已冻结 |
