# Dockrev 部署检查清单页（运维功能完整性判定）

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 目标 / 非目标

### Goals

- 提供独立的部署欢迎/检查页面，面向运维快速确认“功能是否因配置缺失而不可用”。
- 检查模型仅输出 `pass/fail/na`，并给出唯一整体结论 `PASS/FAIL`，避免含糊状态。
- 保持最小配置部署友好：未启用的可选功能标记为 `NA`，不阻塞整体通过。

### Non-goals

- 不接入“启动时硬失败并非 0 退出”的主进程机制。
- 不做远端 registry 探测，不依赖最近 jobs/runtime scan 的时效性数据。

## 范围（Scope）

### In scope

- 新增 `GET /api/deploy-check/report`（只读、零副作用），输出 `overall + checks`。
- 新增 `GET/PUT /api/deploy-welcome`，持久化“是否不再自动打开部署页”偏好。
- 首页首次访问自动跳转到部署检查页（受偏好控制）；设置页可手动再次打开。
- 独立的部署检查页布局，不复用 Dashboard 的导航/信息布局。
- 检查清单按“核心功能 / 条件功能”分组，逐项展示 `summary/impact/recommendation/evidence`。

### Out of scope

- 更新策略本身的改动（仅提供可用性判定与运维提示）。
- 其它页面的信息架构或视觉语言调整。

## 需求（Requirements）

### MUST

- `GET /api/deploy-check/report` 只读且零副作用：未触发任何扫描时仍返回完整报告，且不新增 `jobs/job_logs` 数据。
- 检查项状态仅 `pass/fail/na`；整体结论唯一 `PASS/FAIL`；至少一项 `required=true` 且为 `fail` 时整体为 `FAIL`，并列出 `blockingCheckIds`。
- 未启用的可选功能标记为 `na` 且 `required=false`，不影响整体 `PASS` 判定。
- `feature.registry_auth` 的 required 判定使用严格本地规则。
- `GET/PUT /api/deploy-welcome` 持久化“是否不再自动打开部署页”偏好；勾选后再次访问首页不再自动跳转，但设置页手动打开仍可访问 `/deploy-check`。
- `/deploy-check` 为独立视觉容器（无应用主 layout），检查条目以 checklist 形式呈现。
- 文案必须让运维可直接据 `impact` / `recommendation` / `evidence` 采取行动。

## 行为规格

### HTTP API

| 接口 | 行为 |
| --- | --- |
| `GET /api/deploy-check/report` | 返回 `{ overall, checks[], blockingCheckIds[] }`；`overall ∈ {PASS, FAIL}`；`checks[]` 含 `id/required/status/summary/impact/recommendation/evidence` |
| `GET /api/deploy-welcome` | 返回部署欢迎页偏好 |
| `PUT /api/deploy-welcome` | 更新“是否不再自动打开部署页”偏好 |

### 页面行为

- 首页首次访问：按偏好自动跳转 `/deploy-check`。
- 部署检查页：独立布局，按核心功能/条件功能分组渲染 checklist；顶部展示整体结论与阻塞项。
- 用户勾选“不再自动显示此页面”并点击“进入 Dashboard”：写回偏好后进入主应用。

## 验收标准

- Given 请求 `GET /api/deploy-check/report`，When 未触发任何扫描，Then 仍返回完整报告，且不会新增 `jobs/job_logs` 数据。
- Given 至少一项 `required=true` 检查为 `fail`，When 打开部署检查页，Then 顶部整体结论显示 `FAIL`，并列出 `blockingCheckIds`。
- Given 可选功能未启用，When 生成报告，Then 该项状态为 `na` 且 `required=false`，不影响整体 `PASS` 判定。
- Given 用户勾选“不再自动显示此页面”并点击“进入 Dashboard”，When 再次访问首页，Then 不再自动跳转部署检查页；在设置页手动打开仍可访问该页。
- Given 访问 `/deploy-check`，When 页面渲染，Then 页面为独立视觉容器（无应用主 layout），且检查条目以 checklist 形式呈现。

## 验证

- `cargo test -p dockrev-api`
- `bun run --cwd web build`

## 参考

- `crates/dockrev-api/src/api/mod.rs`
- `crates/dockrev-api/src/deploy_check_refresh_worker.rs`
- `crates/dockrev-api/src/db/settings.rs`
- `web/src/pages/DeployWelcomePage.tsx`
- `web/src/pages/SettingsPage.tsx`
- `web/src/stories/pages/DeployWelcomePage.stories.tsx`
- `docs/plan/pgbb2:deploy-checklist-ops-preflight/PLAN.md`（pending delete approval）
