# 规格（Spec）总览

本目录是当前有效规范的唯一入口：每个 `<topic>/` 存放 `SPEC.md`（契约）、`IMPLEMENTATION.md`（实现覆盖与验证事实）和 `HISTORY.md`（决策原因）。

## 约定

- 新规格使用稳定 kebab-case topic slug，不使用 ID；目录与 `Spec` 路径一一对应。
- 生命周期只取三种值：`active`（现行合同）、`superseded`（已被后继取代，`Successor` 必填）、`archived`（已交付且不再演进的历史合同）。
- 状态、里程碑与 PR 记录属于 `IMPLEMENTATION.md`；变更记录与决策理由属于 `HISTORY.md`；`SPEC.md` 只保留契约。
- 历史计划 `docs/plan/**` 保留为参考（pending delete approval），其迁入后的权威版本在本表。
- 架构决定见 `docs/adr/**`，可复用经验见 `docs/solutions/**`。

## Canonical Topic Specs

| Topic | Lifecycle | Implementation | Spec | Successor | Notes |
| --- | --- | --- | --- | --- | --- |
| app-shell-sidebar-collapse-icons | active | 持续演进；当前覆盖见下方记录。 | `app-shell-sidebar-collapse-icons/SPEC.md` | - | - |
| async-data-continuity | active | 持续演进；当前覆盖见下方记录。 | `async-data-continuity/SPEC.md` | - | - |
| auto-deploy-policy-configurator | active | 持续演进；当前覆盖见下方记录。 | `auto-deploy-policy-configurator/SPEC.md` | - | - |
| auto-update-candidate-settlement | active | 持续演进；当前覆盖见下方记录。 | `auto-update-candidate-settlement/SPEC.md` | - | - |
| brand-media-variants | active | 持续演进；当前覆盖见下方记录。 | `brand-media-variants/SPEC.md` | - | - |
| ci-duration-optimization | active | 持续演进；当前覆盖见下方记录。 | `ci-duration-optimization/SPEC.md` | - | - |
| cleanup-snapshot-first-interaction | active | 持续演进；当前覆盖见下方记录。 | `cleanup-snapshot-first-interaction/SPEC.md` | - | - |
| command-palette | active | 持续演进；当前覆盖见下方记录。 | `command-palette/SPEC.md` | - | - |
| edgeone-origin-timeout-hardening | active | 实现进行中；未完成里程碑见下方记录。 | `edgeone-origin-timeout-hardening/SPEC.md` | - | - |
| ghcr-webhook-package-routing | active | 持续演进；当前覆盖见下方记录。 | `ghcr-webhook-package-routing/SPEC.md` | - | - |
| ghcr-webhook-registry-maintenance | active | 持续演进；当前覆盖见下方记录。 | `ghcr-webhook-registry-maintenance/SPEC.md` | - | - |
| job-history-retention-pagination | active | fast-track（101 SQLite 增长治理 + Docker stats 部分成功 + jobs cursor） | `job-history-retention-pagination/SPEC.md` | - | - |
| job-live-output-event-visibility | active | fast-track（无持久化 job_live_log SSE、命令摘要去重、EVEN 默认隐藏与浏览器偏好） | `job-live-output-event-visibility/SPEC.md` | - | - |
| job-queue-claim-performance | active | 持续演进；当前覆盖见下方记录。 | `job-queue-claim-performance/SPEC.md` | - | - |
| l2nm4-release-failure-telegram-alerts | active | 持续演进；当前覆盖见下方记录。 | `l2nm4-release-failure-telegram-alerts/SPEC.md` | - | - |
| notification-inbox-pwa-badge | active | 持续演进；当前覆盖见下方记录。 | `notification-inbox-pwa-badge/SPEC.md` | - | - |
| overview-homepage-nav | active | 持续演进；当前覆盖见下方记录。 | `overview-homepage-nav/SPEC.md` | - | - |
| public-navigation-page | active | 已实现；公开导航页、`/overview` 迁移、Compose 标签显式公开与匿名读取边界已落地，验证见 `IMPLEMENTATION.md`。 | `public-navigation-page/SPEC.md` | - | - |
| release-channel-promotion | active | 持续演进；当前覆盖见下方记录。 | `release-channel-promotion/SPEC.md` | - | - |
| selected-version-service-updates | active | 持续演进；当前覆盖见下方记录。 | `selected-version-service-updates/SPEC.md` | - | - |
| server-module-decomposition-testbox-gate | active | 持续演进；当前覆盖见下方记录。 | `server-module-decomposition-testbox-gate/SPEC.md` | - | - |
| server-owned-self-checks | active | 持续演进；当前覆盖见下方记录。 | `server-owned-self-checks/SPEC.md` | - | - |
| service-accepted-state-consistency | active | 持续演进；当前覆盖见下方记录。 | `service-accepted-state-consistency/SPEC.md` | - | - |
| service-backup-target-selector | active | 持续演进；当前覆盖见下方记录。 | `service-backup-target-selector/SPEC.md` | - | - |
| service-compose-tag-editor | active | 持续演进；当前覆盖见下方记录。 | `service-compose-tag-editor/SPEC.md` | - | - |
| service-detail-subpages | active | 持续演进；当前覆盖见下方记录。 | `service-detail-subpages/SPEC.md` | - | - |
| service-lifecycle-actions | active | 持续演进；当前覆盖见下方记录。 | `service-lifecycle-actions/SPEC.md` | - | - |
| service-lifecycle-observability | active | 持续演进；当前覆盖见下方记录。 | `service-lifecycle-observability/SPEC.md` | - | - |
| service-resource-monitoring-sse | active | 持续演进；当前覆盖见下方记录。 | `service-resource-monitoring-sse/SPEC.md` | - | - |
| service-tree-context-actions | active | 持续演进；当前覆盖见下方记录。 | `service-tree-context-actions/SPEC.md` | - | - |
| sqlite-write-pressure-batching | active | 已实现，待 101 rollout 验证。 | `sqlite-write-pressure-batching/SPEC.md` | - | - |
| stack-detail-subpages | active | 未开始；需求合同与 ADR 已建立。 | `stack-detail-subpages/SPEC.md` | - | Stack 详情页三分区、Stack 级资源监控与设置边界 |
| standalone-demo-site | active | 持续演进；当前覆盖见下方记录。 | `standalone-demo-site/SPEC.md` | - | - |
| supervisor-auto-match-and-semver-pull | active | 尚未实现（Status=待实现）：labels-first 目标识别、inspect fallback 与 best-effort semver tag 拉取均待落地。 | `supervisor-auto-match-and-semver-pull/SPEC.md` | - | legacy: `docs/plan/nxjyx:supervisor-auto-match-and-semver-pull/PLAN.md` |
| task-result-reason-popover | active | 持续演进；当前覆盖见下方记录。 | `task-result-reason-popover/SPEC.md` | - | - |
| telegram-dynamic-notification-cards | active | 持续演进；当前覆盖见下方记录。 | `telegram-dynamic-notification-cards/SPEC.md` | - | - |
| theme-preference-controls | active | 持续演进；当前覆盖见下方记录。 | `theme-preference-controls/SPEC.md` | - | - |
| unified-page-context-navigation | active | 持续演进；当前覆盖见下方记录。 | `unified-page-context-navigation/SPEC.md` | - | - |
| update-confirm-information-convergence | active | 持续演进；当前覆盖见下方记录。 | `update-confirm-information-convergence/SPEC.md` | - | - |
| update-rollback-diagnostics | active | 持续演进；当前覆盖见下方记录。 | `update-rollback-diagnostics/SPEC.md` | - | - |
| update-running-button-job-link | active | 持续演进；当前覆盖见下方记录。 | `update-running-button-job-link/SPEC.md` | - | - |
| update-status-settle-after-finish | active | fast-track（后端状态收敛 + 前端终态定向刷新） | `update-status-settle-after-finish/SPEC.md` | - | - |
| version-inference-decouple | active | 持续演进；当前覆盖见下方记录。 | `version-inference-decouple/SPEC.md` | - | - |
| version-popover-list-toggle | active | 尚未实现；计划于 2026-02-11 冻结范围与验收标准，M1–M4 均未勾选，无验证结果可记录。 | `version-popover-list-toggle/SPEC.md` | - | legacy: `docs/plan/zwsh7:version-popover-list-toggle/PLAN.md` |
| web-pwa-offline-shell | active | 实现进行中；未完成里程碑见下方记录。 | `web-pwa-offline-shell/SPEC.md` | - | - |
| workflow-failure-notification | active | 持续演进；当前覆盖见下方记录。 | `workflow-failure-notification/SPEC.md` | - | - |
| auto-release-publish-image | superseded | `release.yml` 已收敛为仅 `workflow_run` 触发，并实现“先推镜像后建 Release”的失败语义；该自动发布链路后来被 target-only 手动发布取代。 | `auto-release-publish-image/SPEC.md` | `docs/specs/release-channel-promotion/SPEC.md` | legacy: `docs/plan/0004:auto-release-publish-image/PLAN.md` |
| cleanup-actions-artifacts | superseded | `upload-artifact` 兜底 `retention-days: 1` 与 `cleanup-artifacts` job 已交付，并验证了成功/失败两条路径；该 run 级清理随后被 exact-SHA 准备产物与 readiness receipt 的发布流水线取代。 | `cleanup-actions-artifacts/SPEC.md` | `docs/specs/ci-duration-optimization/SPEC.md` | legacy: `docs/plan/0014:cleanup-actions-artifacts/PLAN.md` |
| detail-route-service-navigation | superseded | successor: `unified-page-context-navigation/SPEC.md`；保留详情树行为与历史证据 | `detail-route-service-navigation/SPEC.md` | `docs/specs/unified-page-context-navigation/SPEC.md` | - |
| fix-floating-tag-candidate-selection | superseded | 2026-02-10 以 PR #64 交付版本排序兜底，`cargo test -p dockrev-api` 通过；该候选选择合同已随后被同 tag digest-only 口径取代，相关代码已移除。 | `fix-floating-tag-candidate-selection/SPEC.md` | `docs/specs/same-tag-digest-only-updates/SPEC.md` | legacy: `docs/plan/6kvn2:fix-floating-tag-candidate-selection/PLAN.md` |
| fix-resolvedtag-multiarch-digest | superseded | 2026-02-05 以 PR #57 交付：registry manifest 解析改为优先返回 header digest，multi-arch 下 `resolvedTag` 可产出，`cargo test -p dockrev-api` 通过。 | `fix-resolvedtag-multiarch-digest/SPEC.md` | `docs/specs/fix-resolvedtag-platform-digest-match/SPEC.md` | legacy: `docs/plan/2dkvs:fix-resolvedtag-multiarch-digest/PLAN.md` |
| github-actions-performance | superseded | 方案 B 已落地（PR job gating、原生 arm64 runner、Docker 产物优先打包、Buildx GHA cache），并记录了对照 baseline 的提速数据；CI 合同后由 exact-SHA source gate 与 candidate readiness 体系取代。 | `github-actions-performance/SPEC.md` | `docs/specs/ci-duration-optimization/SPEC.md` | legacy: `docs/plan/0005:github-actions-performance/PLAN.md` |
| pending-candidate-version-visibility | superseded | 合同已被后继取代；历史实现事实见下方记录。 | `pending-candidate-version-visibility/SPEC.md` | `docs/specs/inference-pending-loading/SPEC.md` | - |
| quality-gates-final-alignment | superseded | 合同已被后继取代；历史实现事实见下方记录。 | `quality-gates-final-alignment/SPEC.md` | `.github/workflows/quality-gates-contract.yml` | - |
| release-api-tag-publish-contract | superseded | 合同已被后继取代；历史实现事实见下方记录。 | `release-api-tag-publish-contract/SPEC.md` | `docs/adr/0008-pr-label-release-identity.md` | - |
| release-automation-alignment | superseded | 单镜像 `dockrev`、嵌入式 Web、`/api/version`、`workflow_run` 自动 tag/Release 与 GHCR 发布已交付；该发布链路随后被 PR 标签身份与 target-only 手动发布取代。 | `release-automation-alignment/SPEC.md` | `docs/specs/release-channel-promotion/SPEC.md` | legacy: `docs/plan/0003:release-automation-alignment/PLAN.md` |
| release-channel-selection | superseded | 合同已被后继取代；历史实现事实见下方记录。 | `release-channel-selection/SPEC.md` | `docs/specs/release-channel-promotion/SPEC.md` | legacy: `docs/plan/mzqkx:prerelease-channel/PLAN.md` |
| release-intent-label-gating | superseded | 2026-01-22 落地 PR 标签 gate、保守跳过策略与标签驱动版本 bump；该标签/自动发版合同随后被 target-only 手动发布取代。 | `release-intent-label-gating/SPEC.md` | `docs/specs/release-channel-promotion/SPEC.md` | legacy: `docs/plan/0006:release-intent-label-gating/PLAN.md` |
| release-queue-live-recovery | superseded | 合同已被后继取代；历史实现事实见下方记录。 | `release-queue-live-recovery/SPEC.md` | `docs/adr/0008-pr-label-release-identity.md` | - |
| release-queue-override-comment-hardening | superseded | 合同已被后继取代；历史实现事实见下方记录。 | `release-queue-override-comment-hardening/SPEC.md` | `docs/adr/0008-pr-label-release-identity.md` | - |
| release-snapshot-queue-alignment | superseded | 合同已被后继取代；历史实现事实见下方记录。 | `release-snapshot-queue-alignment/SPEC.md` | `docs/adr/0008-pr-label-release-identity.md` | - |
| semver-pull-raw-tag-fallback | superseded | 合同已被后继取代；历史实现事实见下方记录。 | `semver-pull-raw-tag-fallback/SPEC.md` | `docs/specs/explicit-update-tag-contract/SPEC.md` | - |
| app-meta-footer | archived | 侧边栏页脚 app meta 已交付（PR #52），覆盖版本读取与失败降级、仓库/开发者外链；Storybook mock 已补齐，计划记录的手工与最小检查项均已完成。 | `app-meta-footer/SPEC.md` | - | legacy: `docs/plan/838ry:app-meta-footer/PLAN.md` |
| auto-version-inference-ui | archived | 后端 runtime digest 采集与 `resolvedTag` 推断/持久化、API 字段与 Web 展示/状态对齐、关键单测与前端门槛三项里程碑全部交付，2026-01-31 通过回归验证。 | `auto-version-inference-ui/SPEC.md` | - | legacy: `docs/plan/zdg25:auto-version-inference-ui/PLAN.md` |
| batch-update-visibility-alignment | archived | 已交付；实现覆盖与验证事实见下方记录。 | `batch-update-visibility-alignment/SPEC.md` | - | - |
| bun-migration | archived | 已完成 npm→Bun 迁移：Bun 锁文件、本地开发/hooks、CI（`setup-bun@v2` + `--frozen-lockfile`）与 Docker builder 全部改为 Bun 口径；`test-storybook` 在 Bun runtime 下不兼容，最终以 Playwr… | `bun-migration/SPEC.md` | - | legacy: `docs/plan/0011:bun-migration/PLAN.md` |
| candidates-endpoint-stability | archived | registry 请求已加超时与并发上限，manifest fan-out 失败降级为 `digest=null` / `archMatch=unknown`，接口在目标时间内稳定返回；回归测试通过。 | `candidates-endpoint-stability/SPEC.md` | - | legacy: `docs/plan/yh457:candidates-endpoint-stability/PLAN.md` |
| check-429-throttle-and-speed | archived | 429 感知重试、per-host 并发闸门与 check job 级 tags/manifest 缓存均已落地并有回归测试；PR #82 的 `PR Label Gate`（run 283）与 `CI (PR)`（run 233）通过。 | `check-429-throttle-and-speed/SPEC.md` | - | legacy: `docs/plan/gnae4:check-429-throttle-and-speed/PLAN.md` |
| check-jobs-stuck-running | archived | 已交付；实现覆盖与验证事实见下方记录。 | `check-jobs-stuck-running/SPEC.md` | - | legacy: `docs/plan/fay4j:check-jobs-stuck-running/PLAN.md` |
| check-parallel-dual-progress | archived | 已交付；实现覆盖与验证事实见下方记录。 | `check-parallel-dual-progress/SPEC.md` | - | - |
| check-parallelism-7-registry-5 | archived | 已交付；实现覆盖与验证事实见下方记录。 | `check-parallelism-7-registry-5/SPEC.md` | - | - |
| check-running-job-recovery | archived | 已交付；实现覆盖与验证事实见下方记录。 | `check-running-job-recovery/SPEC.md` | - | legacy: `docs/plan/wtb4a:check-running-job-recovery/PLAN.md` |
| check-snapshot-decouple-worker | archived | snapshot 采集已从 check 主链路剥离为独立去重任务，含 startup 预热与 digest 变化触发，snapshot API 支持 pending 且前端轮询；后端测试与前端 lint/build 通过，进入快车道 PR 提交流程。 | `check-snapshot-decouple-worker/SPEC.md` | - | legacy: `docs/plan/4cn9r:check-snapshot-decouple-worker/PLAN.md` |
| cleanup-apply-fingerprint-stability | archived | 已交付；实现覆盖与验证事实见下方记录。 | `cleanup-apply-fingerprint-stability/SPEC.md` | - | - |
| cleanup-estimate-fallback-and-topbar-icons | archived | 已交付；实现覆盖与验证事实见下方记录。 | `cleanup-estimate-fallback-and-topbar-icons/SPEC.md` | - | - |
| cleanup-top-action-loading-clarity | archived | 已交付；实现覆盖与验证事实见下方记录。 | `cleanup-top-action-loading-clarity/SPEC.md` | - | - |
| compose-tag-stability | archived | 已交付；实现覆盖与验证事实见下方记录。 | `compose-tag-stability/SPEC.md` | - | - |
| deploy-checklist-ops-preflight | archived | 只读部署检查报告 API、deploy welcome 偏好持久化、独立部署检查页与自动跳转/设置页入口已交付，PR #87 CI 绿灯。 | `deploy-checklist-ops-preflight/SPEC.md` | - | legacy: `docs/plan/pgbb2:deploy-checklist-ops-preflight/PLAN.md` |
| digest-only-image-ref-discovery-fallback | archived | 已交付；实现覆盖与验证事实见下方记录。 | `digest-only-image-ref-discovery-fallback/SPEC.md` | - | - |
| digest-tags-snapshot | archived | 2026-02-18 完成并创建 PR #71：扫描时持久化并 prune digest-tags 快照，新增 snapshot API，Web popovers 改为只读快照，`cargo test` 与 web `lint`/`build` 通过。 | `digest-tags-snapshot/SPEC.md` | - | legacy: `docs/plan/fknrb:digest-tags-snapshot/PLAN.md` |
| discovery-count-timeline | archived | 已交付；实现覆盖与验证事实见下方记录。 | `discovery-count-timeline/SPEC.md` | - | - |
| docker-prune-cleanup-console | archived | 已交付；实现覆盖与验证事实见下方记录。 | `docker-prune-cleanup-console/SPEC.md` | - | - |
| dockrev-aggregate-self-upgrade-guard | archived | 已交付；实现覆盖与验证事实见下方记录。 | `dockrev-aggregate-self-upgrade-guard/SPEC.md` | - | - |
| dockrev-compose-auto-discovery | archived | discovery scan 与周期任务、归档/恢复 API、`POST /api/stacks` 移除、Web 发现/归档视图及部署与配置文档更新均已交付；计划未记录具体测试运行结果。 | `dockrev-compose-auto-discovery/SPEC.md` | - | legacy: `docs/plan/0007:dockrev-compose-auto-discovery/PLAN.md` |
| dockrev-compose-updater | archived | M1–M7（契约/数据模型、registry 扫描与 arch 提示、更新执行与 digest 回滚、mockup 对齐的 Web UI、备份与清理、通知与 Web Push、部署手册）均已交付并通过计划内验收口径。 | `dockrev-compose-updater/SPEC.md` | - | legacy: `docs/plan/0001:dockrev-compose-updater/PLAN.md` |
| dockrev-discovery-config-files-superset | archived | `config_files` variants 归一（superset 选择、交集回退、image-only override 校验）与 warning 诊断已交付，见 PR #60；计划未记录具体测试输出。 | `dockrev-discovery-config-files-superset/SPEC.md` | - | legacy: `docs/plan/p43u7:dockrev-discovery-config-files-superset/PLAN.md` |
| explicit-update-tag-contract | archived | 已交付；实现覆盖与验证事实见下方记录。 | `explicit-update-tag-contract/SPEC.md` | - | - |
| fix-candidate-resolvedtag-display | archived | 共享 helper 抽取与三处页面替换完成，单测与 `bun run build` 通过，PR 已创建且 checks 结果明确；前端候选展示当前仍走 resolved 优先。 | `fix-candidate-resolvedtag-display/SPEC.md` | - | legacy: `docs/plan/rsezg:fix-candidate-resolvedtag-display/PLAN.md` |
| fix-candidate-version-inference | archived | 2026-02-21 完成 M1/M2：后端 `candidate.resolvedTag` 推断、持久化、API 输出与回归测试，前端候选展示切换为 resolved 优先，前端构建验证通过。 | `fix-candidate-version-inference/SPEC.md` | - | legacy: `docs/plan/rc9kk:fix-candidate-version-inference/PLAN.md` |
| fix-image-exec-permission | archived | 已达成交付目标；`runtime-prebuilt` 强制 `dockrev*` 可执行、Release push 前补齐/校验 exec bit，并加入 amd64 镜像阻断性 smoke test。 | `fix-image-exec-permission/SPEC.md` | - | legacy: `docs/plan/kcxtp:fix-image-exec-permission/PLAN.md` |
| fix-overview-services-count | archived | 概览页组头 services 计数改为消费 `StackListItem.services`，并补齐 Storybook 回归场景与 number/array 误用约束；计划未记录具体检查结果。 | `fix-overview-services-count/SPEC.md` | - | legacy: `docs/plan/0009:fix-overview-services-count/PLAN.md` |
| fix-queue-logs-layout-shift | archived | 已完成日志到任务详情页的迁移；列表页不再渲染日志，长 token 在详情页容器内可读，PR #58 合入。 | `fix-queue-logs-layout-shift/SPEC.md` | - | legacy: `docs/plan/bgwkw:fix-queue-logs-layout-shift/PLAN.md` |
| fix-resolvedtag-platform-digest-match | archived | 2026-02-06 交付（PR #61）：registry manifest 同时暴露 index 与平台 digest，resolvedTag 与 no-update fast-path 均支持双口径匹配，`cargo test -p dockrev-api` 通过。 | `fix-resolvedtag-platform-digest-match/SPEC.md` | - | legacy: `docs/plan/n2z72:fix-resolvedtag-platform-digest-match/PLAN.md` |
| fix-update-confirm-modal-popover-target | archived | 弹窗内 popover 层级、默认目标锁定 `initialTag`、candidates 在 floating tag 场景 semver-first 排序全部交付（PR #70），本地 `cargo test` 与 web lint/build/storybook 回归通过。 | `fix-update-confirm-modal-popover-target/SPEC.md` | - | legacy: `docs/plan/zt9ks:fix-update-confirm-modal-popover-target/PLAN.md` |
| fix-update-job-stale-container-id | archived | 已交付；实现覆盖与验证事实见下方记录。 | `fix-update-job-stale-container-id/SPEC.md` | - | legacy: `docs/plan/832pb:fix-update-job-stale-container-id/PLAN.md` |
| forward-auth-project-authz-and-deploy-docs | archived | 已交付；实现覆盖与验证事实见下方记录。 | `forward-auth-project-authz-and-deploy-docs/SPEC.md` | - | - |
| forward-auth-transparent-boundary-repair | archived | 已交付；实现覆盖与验证事实见下方记录。 | `forward-auth-transparent-boundary-repair/SPEC.md` | - | - |
| ghcr-picker-width-linked-filters | archived | 已交付；实现覆盖与验证事实见下方记录。 | `ghcr-picker-width-linked-filters/SPEC.md` | - | - |
| ghcr-sync-all-and-repo | archived | 已交付；实现覆盖与验证事实见下方记录。 | `ghcr-sync-all-and-repo/SPEC.md` | - | - |
| ghcr-webhook-inbox | archived | 已交付；实现覆盖与验证事实见下方记录。 | `ghcr-webhook-inbox/SPEC.md` | - | - |
| ghcr-webhook-inbox-sse | archived | 已交付；实现覆盖与验证事实见下方记录。 | `ghcr-webhook-inbox-sse/SPEC.md` | - | - |
| ghcr-webhook-jobization | archived | 已交付；实现覆盖与验证事实见下方记录。 | `ghcr-webhook-jobization/SPEC.md` | - | - |
| ghcr-webhook-registry-links | archived | 已交付；实现覆盖与验证事实见下方记录。 | `ghcr-webhook-registry-links/SPEC.md` | - | - |
| ghcr-webhook-service-check | archived | 已交付；实现覆盖与验证事实见下方记录。 | `ghcr-webhook-service-check/SPEC.md` | - | - |
| github-package-webhook-registration | archived | 已完成后端 settings/resolve/sync/receiver、Web UI Settings 配置区、测试补齐与 README 使用说明（2026-01-31）。 | `github-package-webhook-registration/SPEC.md` | - | legacy: `docs/plan/hkr8b:github-package-webhook-registration/PLAN.md` |
| github-release-drawer | archived | 已交付；实现覆盖与验证事实见下方记录。 | `github-release-drawer/SPEC.md` | - | - |
| inference-pending-loading | archived | 已交付；实现覆盖与验证事实见下方记录。 | `inference-pending-loading/SPEC.md` | - | - |
| job-progress-and-check-speed | archived | 统一 `progress` 模型与 SSE `job_progress` 已落地，`check all` 有界并发 + 节流写入，Queue/JobDetail 均展示进度并兼容历史任务；后端测试与前端 build/lint 通过。 | `job-progress-and-check-speed/SPEC.md` | - | legacy: `docs/plan/yd6wp:job-progress-and-check-speed/PLAN.md` |
| job-tag-spacing | archived | 已交付；实现覆盖与验证事实见下方记录。 | `job-tag-spacing/SPEC.md` | - | - |
| large-file-governance | archived | 已交付；实现覆盖与验证事实见下方记录。 | `large-file-governance/SPEC.md` | - | - |
| new-version-discovery-count | archived | 已交付；实现覆盖与验证事实见下方记录。 | `new-version-discovery-count/SPEC.md` | - | - |
| new-version-notification-records | archived | 已交付；实现覆盖与验证事实见下方记录。 | `new-version-notification-records/SPEC.md` | - | - |
| new-version-notify-event-settle-explicit-version | archived | 已交付；实现覆盖与验证事实见下方记录。 | `new-version-notify-event-settle-explicit-version/SPEC.md` | - | - |
| new-version-notify-settle-and-copy | archived | 已交付；实现覆盖与验证事实见下方记录。 | `new-version-notify-settle-and-copy/SPEC.md` | - | - |
| no-default-ports | archived | 已落地 `web` 四个开发/测试服务的显式高位端口与 strictPort 语义、统一 env 覆盖入口及文档/CI 口径；2026-01-23 CI 验证通过，计划完结。 | `no-default-ports/SPEC.md` | - | legacy: `docs/plan/0010:no-default-ports/PLAN.md` |
| notification-channel-test-bubbles | archived | 已交付；实现覆盖与验证事实见下方记录。 | `notification-channel-test-bubbles/SPEC.md` | - | - |
| notification-event-switches-and-new-alerts | archived | 已交付；实现覆盖与验证事实见下方记录。 | `notification-event-switches-and-new-alerts/SPEC.md` | - | - |
| octorill-release-notes-provider | archived | 已交付；实现覆盖与验证事实见下方记录。 | `octorill-release-notes-provider/SPEC.md` | - | - |
| overview-card-job-list | archived | 已交付；实现覆盖与验证事实见下方记录。 | `overview-card-job-list/SPEC.md` | - | - |
| overview-discovery-card-readability | archived | 已交付；实现覆盖与验证事实见下方记录。 | `overview-discovery-card-readability/SPEC.md` | - | - |
| overview-discovery-error-detail-dialog | archived | 已交付；实现覆盖与验证事实见下方记录。 | `overview-discovery-error-detail-dialog/SPEC.md` | - | - |
| overview-running-row-progress-bg | archived | 已交付；实现覆盖与验证事实见下方记录。 | `overview-running-row-progress-bg/SPEC.md` | - | - |
| pages-public-demo | archived | 已交付；实现覆盖与验证事实见下方记录。 | `pages-public-demo/SPEC.md` | - | - |
| pages-storybook-entry | archived | 已交付；实现覆盖与验证事实见下方记录。 | `pages-storybook-entry/SPEC.md` | - | - |
| persist-candidates-view-state | archived | 已完成标签 URL 化与按标签隔离的 stack 折叠持久化，PR #59 合入。 | `persist-candidates-view-state/SPEC.md` | - | legacy: `docs/plan/43fyu:persist-candidates-view-state/PLAN.md` |
| popover-local-refresh-snapshot-concurrency | archived | 已交付；实现覆盖与验证事实见下方记录。 | `popover-local-refresh-snapshot-concurrency/SPEC.md` | - | - |
| prefetch-candidate-loading-before-hover | archived | 已交付；实现覆盖与验证事实见下方记录。 | `prefetch-candidate-loading-before-hover/SPEC.md` | - | - |
| progress-bar-smoothing | archived | 已交付；实现覆盖与验证事实见下方记录。 | `progress-bar-smoothing/SPEC.md` | - | - |
| queue-readable-task-name | archived | 已交付；实现覆盖与验证事实见下方记录。 | `queue-readable-task-name/SPEC.md` | - | - |
| release-latest-pointer-fix | archived | 已交付；实现覆盖与验证事实见下方记录。 | `release-latest-pointer-fix/SPEC.md` | - | - |
| release-publication-latest-pr-comment | archived | 已交付；实现覆盖与验证事实见下方记录。 | `release-publication-latest-pr-comment/SPEC.md` | - | - |
| release-supervisor-assets | archived | 已在 Release workflow 中追加 8 个 `dockrev-supervisor_*` assets（含 `*.tar.gz.sha256`）并加入打包后自校验，`README.md` 交付物口径同步更新（2026-01-26）。 | `release-supervisor-assets/SPEC.md` | - | legacy: `docs/plan/0013:release-supervisor-assets/PLAN.md` |
| remove-sidebar-compose-move-to-detail | archived | 已交付；实现覆盖与验证事实见下方记录。 | `remove-sidebar-compose-move-to-detail/SPEC.md` | - | - |
| repo-url-auto-backfill | archived | 已交付；实现覆盖与验证事实见下方记录。 | `repo-url-auto-backfill/SPEC.md` | - | - |
| resume-refresh-update-candidates | archived | 已交付；实现覆盖与验证事实见下方记录。 | `resume-refresh-update-candidates/SPEC.md` | - | - |
| rspress-docs-site | archived | 已交付；实现覆盖与验证事实见下方记录。 | `rspress-docs-site/SPEC.md` | - | - |
| runtime-drift-scan-sse | archived | 已交付；运行态 digest 对账、moving tag 兜底与只读页面不触发扫描均已落地并有定向测试覆盖。 | `runtime-drift-scan-sse/SPEC.md` | - | legacy: `docs/plan/8xt2t:runtime-drift-scan-sse/PLAN.md` |
| same-tag-digest-only-updates | archived | 2026-02-20 以 PR #74 交付同 tag digest-only 口径：移除 `/candidates`、更新请求锁定扫描 digest（409）、Web 去掉版本选择，并在 `codex-testbox` 完成隔离集成验证。 | `same-tag-digest-only-updates/SPEC.md` | - | legacy: `docs/plan/vah6t:same-tag-digest-only-updates/PLAN.md` |
| service-image-links-and-repo-url | archived | 已交付；实现覆盖与验证事实见下方记录。 | `service-image-links-and-repo-url/SPEC.md` | - | - |
| service-manual-rollback | archived | 已交付；实现覆盖与验证事实见下方记录。 | `service-manual-rollback/SPEC.md` | - | - |
| service-update-explicit-target-tag | archived | 已交付；实现覆盖与验证事实见下方记录。 | `service-update-explicit-target-tag/SPEC.md` | - | - |
| settings-autosave-ghcr-error-alignment | archived | 已交付；实现覆盖与验证事实见下方记录。 | `settings-autosave-ghcr-error-alignment/SPEC.md` | - | - |
| settings-ghcr-picker-ux | archived | 已交付；实现覆盖与验证事实见下方记录。 | `settings-ghcr-picker-ux/SPEC.md` | - | - |
| settings-ghcr-resolve-loading | archived | 已交付；实现覆盖与验证事实见下方记录。 | `settings-ghcr-resolve-loading/SPEC.md` | - | - |
| settings-public-base-url-suggest | archived | 已交付；实现覆盖与验证事实见下方记录。 | `settings-public-base-url-suggest/SPEC.md` | - | - |
| settings-scheduled-cron-tasks | archived | 已交付；实现覆盖与验证事实见下方记录。 | `settings-scheduled-cron-tasks/SPEC.md` | - | - |
| shadcn-ui-alignment-storybook | archived | 已交付；实现覆盖与验证事实见下方记录。 | `shadcn-ui-alignment-storybook/SPEC.md` | - | - |
| snapshot-pending-loading-state | archived | 已交付；实现覆盖与验证事实见下方记录。 | `snapshot-pending-loading-state/SPEC.md` | - | - |
| snapshot-scan-conservative-filter | archived | 已交付；实现覆盖与验证事实见下方记录。 | `snapshot-scan-conservative-filter/SPEC.md` | - | - |
| split-images | archived | 已交付：Dockerfile 提供 `runtime-supervisor-prebuilt` target，Release 推送 `dockrev-supervisor:<version>`/`:sha-<sha>`/`:latest` 并逐 tag 校验 digest，deploy compo… | `split-images/SPEC.md` | - | legacy: `docs/plan/h6dwy:split-images/PLAN.md` |
| split-version-popovers | archived | Versions 行已拆分为当前/候选两个独立 popover，原生 `title` 移除，当前版本 digest→tags 完整列表补齐（PR #63）；`web` lint 与 build 按计划通过。 | `split-version-popovers/SPEC.md` | - | legacy: `docs/plan/k7hsm:split-version-popovers/PLAN.md` |
| status-dot-iconify | archived | 已交付；实现覆盖与验证事实见下方记录。 | `status-dot-iconify/SPEC.md` | - | - |
| storybook-theme-switching | archived | 已交付 `web/` Storybook（React + Vite）接入、toolbar 主题切换、应用显式主题与持久化、代表性状态 stories，并把 `build-storybook` + `test-storybook` 纳入 CI（2026-01-20）。 | `storybook-theme-switching/SPEC.md` | - | legacy: `docs/plan/0002:storybook-theme-switching/PLAN.md` |
| supervisor-dark-theme-same-origin-share | archived | 已交付；实现覆盖与验证事实见下方记录。 | `supervisor-dark-theme-same-origin-share/SPEC.md` | - | - |
| supervisor-log-newlines | archived | 日志渲染已解码字面量 `\\n`/`\\r\\n` 并以保留空白容器按行展示，补齐最小回归测试；计划未记录具体测试输出。 | `supervisor-log-newlines/SPEC.md` | - | legacy: `docs/plan/9wyaj:supervisor-log-newlines/PLAN.md` |
| supervisor-log-ops-tabs | archived | 已交付；实现覆盖与验证事实见下方记录。 | `supervisor-log-ops-tabs/SPEC.md` | - | - |
| supervisor-rollback-popconfirm | archived | 已交付；实现覆盖与验证事实见下方记录。 | `supervisor-rollback-popconfirm/SPEC.md` | - | - |
| supervisor-roomier-layout | archived | 已交付；实现覆盖与验证事实见下方记录。 | `supervisor-roomier-layout/SPEC.md` | - | - |
| supervisor-route-failsafe | archived | 主服务已对 supervisor API 路径返回 502 JSON、对 base 根路径返回兜底 HTML 页面，并保留配置驱动的拦截前缀；计划里程碑未勾选、未记录测试结果。 | `supervisor-route-failsafe/SPEC.md` | - | legacy: `docs/plan/a2zdt:supervisor-route-failsafe/PLAN.md` |
| supervisor-self-upgrade-meta | archived | 已交付；实现覆盖与验证事实见下方记录。 | `supervisor-self-upgrade-meta/SPEC.md` | - | - |
| supervisor-self-upgrade-running-buttons | archived | 已交付；实现覆盖与验证事实见下方记录。 | `supervisor-self-upgrade-running-buttons/SPEC.md` | - | - |
| table-guide-line-alignment | archived | 引导线改为 CSS token + 重复背景渲染，并移除 JS 分段计算（PR #49）；service name 两行 clamp 已落地，Storybook 上的 Playwright 几何/截图验证已完成。 | `table-guide-line-alignment/SPEC.md` | - | legacy: `docs/plan/9m2ra:table-guide-line-alignment/PLAN.md` |
| tag-popover-trigger-text-only | archived | trigger 命中区域已收窄为仅文本（`VersionTagsPopover`），空白误触消除（PR #62）；`web` lint 与 build 按计划通过。 | `tag-popover-trigger-text-only/SPEC.md` | - | legacy: `docs/plan/9as6k:tag-popover-trigger-text-only/PLAN.md` |
| telegram-group-token-mask | archived | 已交付；实现覆盖与验证事实见下方记录。 | `telegram-group-token-mask/SPEC.md` | - | - |
| topbar-user-identity-popover | archived | 已交付；实现覆盖与验证事实见下方记录。 | `topbar-user-identity-popover/SPEC.md` | - | - |
| ui-retheme-uipro-max | archived | 已交付；实现覆盖与验证事实见下方记录。 | `ui-retheme-uipro-max/SPEC.md` | - | - |
| uipro-codex-integration | archived | 已交付；实现覆盖与验证事实见下方记录。 | `uipro-codex-integration/SPEC.md` | - | - |
| update-action-button-spin | archived | 已交付；实现覆盖与验证事实见下方记录。 | `update-action-button-spin/SPEC.md` | - | - |
| update-button-refresh-spinner-recovery | archived | fast-track（provider hydration + hydration regression tests + storybook visual evidence） | `update-button-refresh-spinner-recovery/SPEC.md` | - | - |
| update-button-route-return-spin | archived | fast-track（follow-up to `update-action-button-spin`：AppShell 级共享 tracker + browser back 回归 + storybook tests 通过） | `update-button-route-return-spin/SPEC.md` | - | - |
| update-buttons-self-upgrade | archived | M1–M4 已交付：三类 apply 入口、supervisor 自我升级页面与状态 API、回滚与恢复路径、Storybook 交互覆盖与文档同步。 | `update-buttons-self-upgrade/SPEC.md` | - | legacy: `docs/plan/0012:update-buttons-self-upgrade/PLAN.md` |
| update-job-docker-auth-bridge | archived | 已交付；实现覆盖与验证事实见下方记录。 | `update-job-docker-auth-bridge/SPEC.md` | - | - |
| update-job-idempotent-retry | archived | 已交付；实现覆盖与验证事实见下方记录。 | `update-job-idempotent-retry/SPEC.md` | - | - |
| update-job-progress-live | archived | update job 已改为服务级阶段进度（pull/up/health/complete），runner 支持流式 pull 进度解析并自动降级，Queue/JobDetail 使用 indeterminate 兜底；自动化验证通过。 | `update-job-progress-live/SPEC.md` | - | legacy: `docs/plan/6uedm:update-job-progress-live/PLAN.md` |
| update-job-rollback-digest-contract | archived | 已交付；实现覆盖与验证事实见下方记录。 | `update-job-rollback-digest-contract/SPEC.md` | - | - |
| version-anomaly-marker-auto-skip | archived | 已交付；实现覆盖与验证事实见下方记录。 | `version-anomaly-marker-auto-skip/SPEC.md` | - | - |
| version-inference-convergence | archived | 已交付；实现覆盖与验证事实见下方记录。 | `version-inference-convergence/SPEC.md` | - | - |
| version-inference-observability | archived | 已交付；实现覆盖与验证事实见下方记录。 | `version-inference-observability/SPEC.md` | - | - |
| version-inference-task-progress-and-running-pill | archived | 已交付；实现覆盖与验证事实见下方记录。 | `version-inference-task-progress-and-running-pill/SPEC.md` | - | - |
| version-link-to-release | archived | 版本号链接已从 repo tree 改为 release tag，aria-label / title 同步更新，PR #69 合入。 | `version-link-to-release/SPEC.md` | - | legacy: `docs/plan/fc8ua:version-link-to-release/PLAN.md` |
| version-popover-debug-bubbles | archived | ServiceDetail banner 已改为 current / candidate 双 popover，trigger 不再显示 `?`/`标签=?`，digest tags 增加扫描摘要与「可能不完整」提示（PR #63）；`cargo test -p dockrev-api` 与 `we… | `version-popover-debug-bubbles/SPEC.md` | - | legacy: `docs/plan/dxdvu:version-popover-debug-bubbles/PLAN.md` |
| version-popover-polish | archived | 更新确认 modal 的目标版本行改用版本气泡、冗余提示文案移除、digest tags 完整列表 + 过滤/复制已交付（PR #63）；`web` lint 与 build 按计划通过。 | `version-popover-polish/SPEC.md` | - | legacy: `docs/plan/updxj:version-popover-polish/PLAN.md` |
| version-tag-prefix-parsing | archived | 2026-02-02 实现并合并（PR #47）：`parse_version()` 支持数字前缀解析，`15-alpine`/`15.6-alpine`/`5.1.4_v2.0.11` 均可解析，回归测试通过。 | `version-tag-prefix-parsing/SPEC.md` | - | legacy: `docs/plan/qsfyj:version-tag-prefix-parsing/PLAN.md` |
| version-tags-popover | archived | 候选版本 tags 气泡已交付（PR #45）：digest→tags 聚合、Overview / Services 接入、hover 打开 / click 固定 / `ESC` 与点空白关闭；`web` lint 与 build 按计划通过。 | `version-tags-popover/SPEC.md` | - | legacy: `docs/plan/8fjbt:version-tags-popover/PLAN.md` |

## 快速新增一个规格

1. 选择稳定、唯一的 kebab-case topic slug。
2. 新建目录：`docs/specs/<topic>/`。
3. 创建 `SPEC.md`、`IMPLEMENTATION.md` 与 `HISTORY.md`。
4. 在本表新增一行。
