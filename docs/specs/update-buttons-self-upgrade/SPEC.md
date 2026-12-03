# Dockrev Web：一键执行更新（service/stack/all）与自我升级策略

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- Web UI 曾只提供“扫描更新”（check）与“预览更新”（dry-run），缺少 `mode=apply` 入口，操作员必须绕过 UI 才能升级。
- Dockrev 更新自身时会出现“自我升级”：更新过程会重启正在运行的 Dockrev 容器。若由 Dockrev 自己执行，进度与状态会随进程中断而丢失。

## 目标 / 非目标

### Goals

- 提供三类执行更新入口：service、stack、all，点击后直接创建 update job 并可进入队列追踪。
- 自我升级由独立执行者完成，并提供在 Dockrev 重启窗口内仍可访问的页面与状态 API。
- 自我升级必须可恢复、可回滚，并在失败时给出可行动的失败原因。

### Non-goals

- 不引入 RBAC / 多角色 / 多租户权限模型。
- 不实现自动更新策略语言或定时自动更新（另见自动更新策略规范）。
- 不在本主题内默认开放 `allowArchMismatch=true`；arch 不匹配仍由确认信息提示。

## 范围（Scope）

### In scope

- Web：apply 入口、最小确认、busy/错误提示、队列引导。
- Web：自我升级独立页面与从 Dockrev 服务的跳转入口。
- Supervisor：自我升级执行、状态 API、状态持久化与恢复、失败回滚。
- 文档：从 UI 更新与自我升级的最小操作说明与鉴权前提。

### Out of scope

- 新增 Dockrev 本体 `/api/*` 端点；复用 `POST /api/updates`。
- 为普通服务更新引入宿主机 agent/sidecar；本主题的执行者只服务自我升级。

## 需求（Requirements）

### MUST

- UI 提供三个 apply 入口：`all`、`stack`（+`stackId`）、`service`（+`stackId`+`serviceId`）；service 入口同时存在于 Service Detail 与服务列表行。
- 触发更新调用 `POST /api/updates`，请求体固定为 `mode="apply"`、`allowArchMismatch=false`、`backupMode="inherit"`、`reason="ui"`。
- 触发前给出最小确认，内容至少包含 scope、目标名称与“可能触发回滚/重启”的提示。
- 错误必须可读：`401` 提示需要登录（forward header）；`409` 提示该 stack 正在更新；网络错误不得静默失败。
- 触发成功后展示 `jobId` 并提供进入队列的入口。
- 目标服务被识别为 Dockrev 自身时，更新动作不得走 `POST /api/updates`，必须跳转自我升级页面。
- 自我升级页面在 Dockrev 重启期间仍可用，页面刷新或 supervisor 进程重启后能恢复到同一 `opId` 的最新状态。
- 自我升级失败时尝试回滚到 previous digest，并展示失败原因与回滚结果。
- 系统设置页提供固定的自我升级入口，避免 Dockrev 服务被归档或过滤后无法进入。
- `GET {selfUpgradeBaseUrl}/self-upgrade` 非 2xx（含 401）或网络失败时，Dockrev 服务上的“升级 Dockrev”入口显示 supervisor offline 并禁用，提供重试检查与说明入口。

## 接口契约

- UI apply 组件、自我升级页面、supervisor HTTP API、supervisor CLI runner、状态文件与配置的契约清单保留在遗留目录：`docs/plan/0012:update-buttons-self-upgrade/contracts/`（pending delete approval）。
- 当前有效的外部行为以本文需求与 `## 验收标准` 为准；遗留契约文档只作为设计留档。

## 验收标准

- Given 已登录且目标服务可更新，When 点击服务级 apply 并确认，Then 创建 update job 并可在队列看到该 job。
- Given 已登录且 stack 下存在可更新服务，When 点击“更新此 stack”并确认，Then 创建 `scope=stack` 的 job。
- Given 已登录且存在可更新服务，When 点击“更新全部”并确认，Then 创建 `scope=all` 的 job。
- Given 未注入 forward header，When 点击任一 apply 入口，Then 提示需要登录且不展示“已开始更新”。
- Given 同一 stack 已有 running update job，When 再次触发，Then UI 对 `409` 给出明确提示且不重复创建任务。
- Given 目标服务是 Dockrev 自身，When 点击“升级”，Then 跳转自我升级页面且不调用 `POST /api/updates`。
- Given 自我升级执行中 Dockrev 短暂不可用，When 页面刷新，Then 自我升级页面仍展示进度并在 Dockrev 恢复后引导返回。
- Given 自我升级失败，When supervisor 执行回滚，Then 页面展示失败原因、回滚结果与“查看日志/重试”入口。

## 验证

- `cargo test -p dockrev-api`
- `bun run lint`、`bun run build`
- `bun run test-storybook`：apply 按钮启用/禁用与点击后请求参数两个代表性场景。
- Supervisor 单测/集成测试覆盖状态持久化、幂等重入与失败回滚。

## 参考

- `web/src/pages/OverviewPage.tsx`
- `web/src/pages/ServicesPage.tsx`
- `web/src/pages/ServiceDetailPage.tsx`
- `web/src/api.ts`
- `crates/dockrev-api/src/api/types.rs`
- `docs/specs/dockrev-aggregate-self-upgrade-guard/SPEC.md`
- `docs/specs/explicit-update-tag-contract/SPEC.md`
- `docs/plan/0012:update-buttons-self-upgrade/PLAN.md`（pending delete approval）
