# Dockrev 产品需求文档（PRD）

> 本文件定义产品级目标、用户、范围与成功口径；逐条行为合同以 `docs/specs/<topic>/SPEC.md` 为准，领域术语见 `CONTEXT.md` 与 `GLOSSARY.md`。

## 1. 文档定位

PRD 回答“为谁解决什么问题、做到什么程度算成功”，不记录实现细节、任务状态或 PR 过程。

一条需求如果需要可执行的验收细节，应落到对应主题 spec：本文件只给产品级口径、优先级和关联入口。

产品身份与品牌约束见 `PRODUCT.md`；架构级且难逆转的决定见 `docs/adr/**`；可复用排障经验见 `docs/solutions/**`。

新需求先进入 spec 评审；只有它改变产品范围、优先级或成功口径时，才回写本文件。

## 2. 产品概述

Dockrev 是自托管的 Docker/Compose 更新管理器，把“发现服务、判断是否有更新、预览、执行、验证结果、失败回滚”收在一个需要鉴权的 Web 控制台里。

它面向自己维护宿主机与 Compose 文件的运维者，而不是托管多租户集群的平台团队；所有写操作都发生在 owner 自己的 Docker 环境。

产品承诺是状态诚实：运行态、候选、健康、可用性、恢复结果都必须反映真实观测，不能为了好看而伪造。

## 3. 用户与场景

| 用户 | 主要场景 | 期望 |
| --- | --- | --- |
| 自托管运维者 | 日常巡检、决定是否升级、执行更新 | 一屏看清哪些服务需要动作，更新后能确认结果 |
| Homelab 维护者 | 频繁更换镜像 tag、试新版本、失败回退 | 更新可预览、可回滚，失败原因直接可读 |
| 小型基础设施 owner | 多 Stack 统一维护、备份与清理 | 批量动作范围可控，备份与资源不无限增长 |
| 评估者 / 新用户 | 无环境试玩、读文档 | 公开 demo 与文档站能说明产品真实形态，不伪装成生产数据 |

## 4. 目标与非目标

### 产品目标

1. 让“扫描 → 判断 → 执行 → 验证”在一个控制台内闭环，且每一步都有可追踪的任务或状态证据。
2. 让更新动作的范围、目标版本和风险可见：更新前知道影响哪些服务，更新后知道是否真正成功。
3. 让失败可恢复：回滚、诊断和重试路径不依赖手工猜命令。
4. 让长期运行可控：任务、资源采样、通知积压和备份都有明确保留边界。

### 非目标

- 不做托管式 fleet 管理、多租户或跨组织资源编排。
- 不引入 RBAC / 多角色权限模型；授权沿用 `forward` / `oidc` 方案提供的身份与 allowlist，`public` 方案不做身份与 allowlist 判定（见 [ADR 0025](./adr/0025-explicit-auth-scheme.md)）。
- 不做跨 tag 的版本升级；更新语义限定为同 tag 的新 digest。
- 不编排 Kubernetes、Swarm 或非 Compose 工作负载。
- 不替代监控平台：资源监控用于操作判断，不承诺长期时序存储。

## 5. 能力范围

优先级表示产品投入顺序，不代表交付状态；当前覆盖见第 8 节。

### P0 核心闭环

| ID | 需求 | 验收口径 | 关联 |
| --- | --- | --- | --- |
| PRD-A1 | 自动发现 Compose 项目与服务，按运行容器与 Compose labels 分组；停止的项目保持可见，文件全缺失才标记 `missing` | 新起一个 Compose 项目后无需手工注册即可出现在服务列表；`stopped`/`missing` 状态与恢复入口可见 | `specs/dockrev-compose-auto-discovery/SPEC.md` |
| PRD-A2 | 更新判定为“同 tag 的新 digest”；floating tag 可给出推断版本但不改变 tag 身份 | 列表与预览显式标出同 tag 候选；不出现跨 tag 升级入口 | `specs/same-tag-digest-only-updates/SPEC.md`、`specs/version-inference-convergence/SPEC.md` |
| PRD-A3 | 扫描与检查可按 scope 执行；候选查询与检查有明确的失败降级 | 单服务失败不阻塞整体终态；429 有重试与冷却，不放大为长尾失败 | `specs/check-429-throttle-and-speed/SPEC.md` |
| PRD-A4 | 执行更新前必须锁定目标 digest；单服务更新由发起方显式提供 `targetTag` + `targetDigest` | 扫描后状态变化返回 `409` 并要求重新扫描；批量更新只提交当前筛选可见的服务 | `specs/explicit-update-tag-contract/SPEC.md`、`specs/batch-update-visibility-alignment/SPEC.md` |
| PRD-A5 | 任务状态、进度与日志可追踪；实时输出不落库，断线只恢复持久化摘要 | Queue 与任务详情状态一致；刷新后不出现假实时日志 | `specs/job-live-output-event-visibility/SPEC.md`、`specs/job-history-retention-pagination/SPEC.md` |
| PRD-A6 | 失败更新可回滚到升级前版本，并给出可读失败原因 | 回滚目标与当前 digest 匹配才可执行；失败任务展示原因与诊断入口 | `specs/service-manual-rollback/SPEC.md`、`specs/update-rollback-diagnostics/SPEC.md` |
| PRD-A7 | 所有写路径需要授权；匿名面只保留健康、版本与 webhook 入口 | 未注入可信身份头时返回 401 且不出现“已开始更新”的误导提示 | `specs/forward-auth-project-authz-and-deploy-docs/SPEC.md` |
| PRD-A8 | Stack 备份有目标、保留集合与延迟清理语义；清理终态任务不删除备份记录 | 备份失败可见；`keepLast` 之外的产物在延迟到期后才可清理 | `specs/service-backup-target-selector/SPEC.md`、`adr/0001-backup-cleanup-eligibility.md` |

### P1 运维效率

| ID | 需求 | 验收口径 | 关联 |
| --- | --- | --- | --- |
| PRD-B1 | 自动更新策略：Stack 设默认，Service 可继承、覆盖或禁用；延迟同时受“首次发现时间”和“落后版本数”约束 | 手动 UI 扫描不会自动部署；定时检查与 GHCR webhook 检查才触发自动执行 | `specs/auto-deploy-policy-configurator/SPEC.md`、`specs/auto-update-candidate-settlement/SPEC.md` |
| PRD-B2 | 服务生命周期操作（启动/停止/重启）带确认与占用互斥 | Compose V1 或无法解析的版本被写入门禁拒绝；任务进行中其他动作组禁用并说明原因 | `specs/service-lifecycle-actions/SPEC.md` |
| PRD-B3 | 资源监控以 SSE 推送当前值并保留 24 小时采样；单容器失败不丢弃同项目其他样本 | 图表区分实时与历史；样本按当前时间窗裁剪 | `specs/service-resource-monitoring-sse/SPEC.md` |
| PRD-B4 | 清理控制台可扫描并应用清理；应用基于稳定指纹，过期结果要求重扫 | 清理前展示可回收范围；状态变化后拒绝使用陈旧指纹 | `specs/cleanup-apply-fingerprint-stability/SPEC.md`、`specs/cleanup-snapshot-first-interaction/SPEC.md` |
| PRD-B5 | 通知支持 Webhook、Telegram、Email、Web Push 与站内收件箱；密钥只写不回显 | 每个渠道可独立测试并展示结果；群组 chatId 明文可见但 Bot Token 始终掩码 | `specs/notification-event-switches-and-new-alerts/SPEC.md`、`specs/telegram-group-token-mask/SPEC.md` |
| PRD-B6 | 可注册 GitHub `package` webhook，按包身份路由到扫描；提供投递收件箱与维护页 | 命中服务的检查优先，零命中回退发现；delivery 失败可见 | `specs/ghcr-webhook-package-routing/SPEC.md`、`specs/ghcr-webhook-registry-maintenance/SPEC.md` |
| PRD-B7 | Dockrev 自身升级由独立 supervisor 执行，状态可在 Dockrev 重启窗口内恢复 | supervisor 不可达时“升级 Dockrev”禁用并给出原因；失败尝试回滚 | `specs/update-buttons-self-upgrade/SPEC.md` |

### P2 体验与交付面

| ID | 需求 | 验收口径 | 关联 |
| --- | --- | --- | --- |
| PRD-C1 | 统一导航：Overview 为服务启动页，Services 为运维大盘，服务详情按概览/历史/版本/监控/备份/日志/设置分区 | 深层路由可直接打开对应分区；移动端抽屉与桌面侧栏行为一致 | `specs/unified-page-context-navigation/SPEC.md`、`specs/service-detail-subpages/SPEC.md` |
| PRD-C2 | PWA 离线壳与只读快照；主题支持 system/light/dark | 断连时展示最后成功快照并明确标注新鲜度；主题偏好跨页面一致 | `specs/web-pwa-offline-shell/SPEC.md`、`specs/theme-preference-controls/SPEC.md` |
| PRD-C3 | 可访问性与响应式达到既定基线 | 核心文本与控件满足 WCAG AA 对比度、键盘可达、320px 宽度可用、支持 reduced motion | `PRODUCT.md` |
| PRD-C4 | 交付面包括版本化 Release、文档站、Storybook 与独立公开 demo | Release 只发布 main 上已通过门禁的提交；demo 使用构建期版本与 mock 数据 | `specs/release-channel-promotion/SPEC.md`、`specs/standalone-demo-site/SPEC.md` |

## 6. 非功能与产品约束

| 类别 | 约束 |
| --- | --- |
| 部署形态 | 单实例、单 owner 的 self-hosted 服务；数据库为 SQLite，不引入外部状态存储 |
| 状态真实性 | 运行态 digest 以运行容器实际镜像为准；未知、陈旧、失败必须显式表达，不得回退成“正常” |
| 写入门禁 | Compose 写操作要求 Compose V2；无法确认版本时拒绝写入并返回可读错误 |
| 性能 | 检查固定 7 并发 worker（启动间隔 1s）；registry per-host 并发固定 7；429 重试默认 3 次、按主机冷却 |
| 数据增长 | 资源采样保留 24 小时；终态任务与新版本通知积压保留 30 天；历史压缩 `VACUUM` 仅在维护窗口手动执行 |
| 安全 | 凭据只写不读；PAT、Bot Token 等密钥在读取时掩码；webhook 触发共享密钥可选 |
| 可观测 | 每类操作产出可追踪任务；服务端自检覆盖启动与后台复查，不依赖网页是否被打开 |
| 可访问性 | 从 320px 移动端到高密度桌面均可操作；状态同时用颜色与文本表达 |

## 7. 成功指标

指标用于判断产品是否兑现承诺，不用于美化报表；目标值需 owner 确认后填入。

| 指标 | 定义 | 目标 |
| --- | --- | --- |
| 决策耗时 | 从发现候选到用户确认更新的时间 | TBD |
| 检查完成时间 | `check all` 从触发到终态的中位耗时 | TBD（历史基线约 6 分 36 秒） |
| 更新成功率 | 终态为 `success` 的更新任务占比 | TBD |
| 失败误报率 | 实际已切换成功但被标记失败的任务占比 | TBD |
| 恢复闭环率 | 失败任务最终通过回滚或重试恢复的比例 | TBD |
| 通知送达率 | 已启用渠道中成功送达的占比 | TBD |
| 离线可用性 | 断连时仍能看到最后成功快照的页面覆盖率 | TBD |

## 8. 当前状态与覆盖

截至 2026-12-03，`docs/specs` 收录 180 个主题：42 个 `active`、122 个 `archived`、16 个 `superseded`；完整清单见 `specs/README.md`。

核心闭环（发现、检查、预览、更新、任务追踪、回滚、备份）已在文档站与 README 中作为现行行为描述。

仍有 active 主题在迭代，例如清理快照优先交互、更新回滚诊断、通知收件箱与 PWA badge、服务接受态一致性；它们的当前覆盖以各自 `IMPLEMENTATION.md` 为准。

已冻结范围但尚未实现的两项：`supervisor` 自动匹配与 semver 拉取（`specs/supervisor-auto-match-and-semver-pull/SPEC.md`）、版本气泡列表折叠（`specs/version-popover-list-toggle/SPEC.md`）。

## 9. 开放问题

- 第 7 节各指标的目标值与测量方式需要 owner 定稿。
- 是否长期保持“无角色区分”的授权模型，还是引入只读角色。
- 公开 demo 与生产鉴权边界的对外表述是否统一到产品文档。
- 备份保留与清理延迟的默认值是否需要按用户规模分档。
- GHCR webhook 是否需要扩展到 GitHub Container Registry 之外的 registry 事件源。

## 10. 需求变更流程

1. 新需求先写或更新对应 `docs/specs/<topic>/SPEC.md`，明确范围、验收与非目标。
2. 影响产品范围、优先级或成功口径时，更新本文件相应章节，并保留关联 spec 指针。
3. 难逆转且存在真实取舍的结构决定写入 `docs/adr/**`，不塞进 PRD。
4. 本文件不记录任务状态、PR 编号、里程碑勾选或 review 过程；这些属于 spec 的 `IMPLEMENTATION.md` 与 `HISTORY.md`。

## 修订

- 2026-12-03：首版，基于 `PRODUCT.md`、README、文档站与 180 个主题 spec 收敛。
