---
title: API 参考（全量）
description: Dockrev API 与 Supervisor API 的全量接口清单。
---

# API 参考（全量）

本页覆盖以下源码中暴露的全部 HTTP 路由：

- `crates/dockrev-api/src/api/mod.rs`
- `crates/dockrev-supervisor/src/app.rs`

## 鉴权模型

- **公开接口**：无需认证头。
- **受保护接口**：身份来源由 `DOCKREV_AUTH_MODE` 决定——`forward` 读入口代理透传的可信头，`oidc` 读 Dockrev 登录会话，`public` 不产生身份也不做 allowlist 判定。`forward` 与 `oidc` 的 allowlist 判定相同，拒绝结论为 `401 auth_required` 或 `403 forbidden`。
- **Forward Auth（`DOCKREV_AUTH_MODE=forward`）**：入口代理可透传来自身份提供方的可信用户/组头；Dockrev 仍自行决定受保护接口是返回数据、`401 auth_required` 还是 `403 forbidden`。
- **Dockrev 鉴权**：Dockrev 读取 `DOCKREV_AUTH_ALLOWED_USER` 与 `DOCKREV_AUTH_ALLOWED_GROUP`；两者各只接受一个值，同时配置时命中任意一个即可通过。没有可接受身份的请求返回 `401 auth_required`，身份已确认但不是管理员的请求返回 `403 forbidden`；`DOCKREV_AUTH_MODE=oidc` 下同一道边界由 Dockrev 的登录会话决定，而不是请求头。
- **拒绝结论**：本页受保护接口表的状态码列按常见情形列出；`403 forbidden` 与 `401 auth_required` 一样会阻断全部管理功能，但公开导航页 `/` 仍可读取。
- **Webhook Secret**：`X-Dockrev-Webhook-Secret` 必须与服务端配置一致。
- **GitHub Signature**：`X-Hub-Signature-256` + `X-GitHub-Event` + `X-GitHub-Delivery`。

---

## Dockrev API（`/api/*`）

### 1) Core

| 方法 | 路径 | 鉴权 | 用途 | 关键状态码 |
| --- | --- | --- | --- | --- |
| GET | `/api/health` | 公开 | 健康探针 | `200` |
| GET | `/api/version` | 公开 | 返回 APP 有效版本 | `200` |
| GET | `/api/public/navigation` | 公开 | 公开导航页的只读数据：分类、服务入口、简化运行状态与账号区状态 | `200` |
| GET | `/api/homepage-icons/{provider}/{path}` | 公开 | 白名单图标代理，供公开导航页与首页使用 | `200` `400` `404` `500` `502` |
| GET | `/api/homepage/nav` | 受保护 | 认证后控制台首页导航 read model | `200` `401` |

### 2) 认证（仅 `DOCKREV_AUTH_MODE=oidc` 下存在）

三个路由都不校验身份：登录要能匿名访问，登出只清除调用方已有的会话。

| 方法 | 路径 | 鉴权 | 用途 | 关键状态码 |
| --- | --- | --- | --- | --- |
| GET | `/api/auth/login` | 公开（仅 `oidc`） | 跳转到身份提供方，携带 `state`、`nonce` 与 PKCE 挑战 | `303` |
| GET | `/api/auth/callback` | 公开（仅 `oidc`） | 校验授权码与 ID token，写入登录会话并下发 cookie | `303` `400` |
| POST | `/api/auth/logout` | 公开（仅 `oidc`） | 删除当前登录会话并清除 cookie | `303` |

### 3) Stacks / Services / Version inference

| 方法 | 路径 | 鉴权 | 用途 | 关键状态码 |
| --- | --- | --- | --- | --- |
| GET | `/api/stacks` | 受保护 | 查询 stack 列表（含 archived 过滤） | `200` `401` `400` |
| POST | `/api/stacks` | 受保护 | 手动注册已禁用（保持接口占位） | `400/405` `401` |
| GET | `/api/stacks/{stack_id}` | 受保护 | 查询 stack 详情 | `200` `404` `401` |
| POST | `/api/stacks/{stack_id}/archive` | 受保护 | 归档 stack | `200` `404` `401` |
| POST | `/api/stacks/{stack_id}/restore` | 受保护 | 取消归档 stack | `200` `404` `401` |
| GET | `/api/stacks/{stack_id}/lifecycle-status` | 受保护 | 查询 Stack Compose 生命周期聚合状态与活动服务操作任务 | `200` `404` `401` |
| POST | `/api/stacks/{stack_id}/lifecycle` | 受保护 | 创建 Stack 启动、停止或重启任务 | `200` `400` `404` `401` `409` |
| POST | `/api/services/{service_id}/archive` | 受保护 | 归档 service | `200` `404` `401` |
| POST | `/api/services/{service_id}/restore` | 受保护 | 取消归档 service | `200` `404` `401` |
| GET | `/api/services/{service_id}/lifecycle-status` | 受保护 | 查询服务 Compose 生命周期状态与活动服务操作任务 | `200` `404` `401` |
| POST | `/api/services/{service_id}/lifecycle` | 受保护 | 创建服务启动、停止或重启任务 | `200` `400` `404` `401` `409` |
| GET | `/api/services/{service_id}/digest-tags` | 受保护 | 查询 digest tags 调试视图（已改为 snapshot-backed；缺失或刷新中时返回 `202 pending`） | `200` `202` `404` `401` |
| GET | `/api/services/{service_id}/digest-tags-snapshot` | 受保护 | 查询 digest tags 快照（目标 digest 正在刷新时返回 `202 pending`） | `200` `202` `404` `401` |
| POST | `/api/services/{service_id}/version-inference/refresh` | 受保护 | 触发指定 digest 的局部版本推断刷新（请求体必须带 `digest`） | `202` `400` `404` `401` |
| GET | `/api/version-inference/overview` | 受保护 | 版本推断总览 | `200` `401` |
| GET | `/api/version-inference/events` | 受保护 | 版本推断事件流（SSE） | `200` `401` |

### 4) Discovery / Check / Runtime scan / Update

| 方法 | 路径 | 鉴权 | 用途 | 关键状态码 |
| --- | --- | --- | --- | --- |
| POST | `/api/discovery/scan` | 受保护 | 触发 discovery 扫描任务 | `200` `401` |
| GET | `/api/discovery/projects` | 受保护 | discovery 项目列表 | `200` `401` |
| POST | `/api/discovery/projects/{project}/archive` | 受保护 | 归档 discovery project | `200` `404` `401` |
| POST | `/api/discovery/projects/{project}/restore` | 受保护 | 恢复 discovery project | `200` `404` `401` |
| POST | `/api/checks` | 受保护 | 创建 check 任务 | `200` `400` `401` `409` |
| POST | `/api/runtime-scans` | 受保护 | 创建 runtime 扫描任务 | `200` `400` `401` `409` |
| POST | `/api/updates` | 受保护 | 创建 update 任务 | `200` `400` `401` `409` |

`GET /api/discovery/projects` 的 `status` 可为 `active`、`stopped`、`missing` 或 `invalid`。`stopped` 表示保存的 Compose 文件仍可读且可解析，但当前没有运行容器；关联 Stack 保持未归档，可使用既有生命周期接口启动。扫描 job 的 `summary` 包含 `stacksStopped`，动作可为 `marked_stopped`。仅所有保存文件均为 `ENOENT` 时才会以 `auto_archive_compose_files_missing` 自动归档；混合缺失、权限/I-O 或解析异常保持 `invalid`。人工归档不会被扫描解除。

- `POST /api/updates` 契约：
  - `scope=service`：必须显式携带 `serviceId + targetTag + targetDigest + pullTags`。
  - `scope=stack|all`：必须显式携带 `targets[]`，元素为 `{ serviceId, targetTag, targetDigest, pullTags }`。
  - 同一服务仍可继续使用 `mode=dry-run` 做预检查。

- 服务生命周期契约：
  - `GET /api/stacks/{stack_id}/lifecycle-status` 聚合 Stack 内服务状态，并返回覆盖任一服务的 queued/running update、rollback、service lifecycle 或 stack lifecycle 任务。
  - `POST /api/stacks/{stack_id}/lifecycle` 请求体同样为 `{ "action": "start" | "stop" | "restart" }`。Compose V2 启动执行项目级 `up -d --pull never --no-recreate`，Compose V1 执行项目级 `start`；停止和重启执行项目级对应命令。
  - `GET /api/services/{service_id}/lifecycle-status` 返回 `state=running|stopped|partial|unknown`，并在存在同服务更新、回滚或生命周期任务时返回 `activeJob`。
  - `POST /api/services/{service_id}/lifecycle` 请求体为 `{ "action": "start" | "stop" | "restart" }`。Compose V2 启动执行 `up -d --pull never --no-recreate --no-deps`，Compose V1 执行 `start`（仅启动已有容器）；两者都不会拉取镜像、替换已有容器或启动依赖服务。Compose V1 不存在容器时返回不可用。停止和重启分别执行对应 Compose 命令。
  - Stack 生命周期锁定其中全部服务，与 update、rollback 和 service lifecycle 双向互斥；冲突返回 `409` 和 `existingJobId`。Dockrev 自身服务以及包含 Dockrev 的 Stack 不支持普通生命周期接口。

### 5) Jobs / Events

| 方法 | 路径 | 鉴权 | 用途 | 关键状态码 |
| --- | --- | --- | --- | --- |
| GET | `/api/jobs` | 受保护 | 作业列表 | `200` `401` |
| GET | `/api/jobs/events` | 受保护 | 作业事件流（SSE） | `200` `401` |
| GET | `/api/jobs/{job_id}` | 受保护 | 单作业详情 | `200` `404` `401` |
| GET | `/api/jobs/{job_id}/events` | 受保护 | 单作业事件流（SSE） | `200` `404` `401` |

### 6) Ignores / Service settings / Notifications / Settings

| 方法 | 路径 | 鉴权 | 用途 | 关键状态码 |
| --- | --- | --- | --- | --- |
| GET | `/api/ignores` | 受保护 | 忽略规则列表 | `200` `401` |
| POST | `/api/ignores` | 受保护 | 新建忽略规则 | `200` `400` `401` |
| DELETE | `/api/ignores` | 受保护 | 删除忽略规则 | `200` `400` `401` |
| GET | `/api/services/{service_id}/settings` | 受保护 | 服务级设置查询 | `200` `404` `401` |
| PUT | `/api/services/{service_id}/settings` | 受保护 | 服务级设置更新 | `200` `400` `404` `401` |
| GET | `/api/notifications` | 受保护 | 通知配置读取（`botToken` 不回传，`botTokenConfigured` + `chatId` 明文） | `200` `401` |
| PUT | `/api/notifications` | 受保护 | 通知配置更新 | `200` `400` `401` |
| POST | `/api/notifications/test` | 受保护 | 发送测试通知 | `200` `400` `401` |
| GET | `/api/settings` | 受保护 | 系统设置读取 | `200` `401` |
| PUT | `/api/settings` | 受保护 | 系统设置更新 | `200` `400` `401` |

- `POST /api/notifications/test` 从 `2026-03-05` 起将测试通知下游 payload 切换为 **v2（breaking）**：
  - 不再发送旧字段 `type/ts/message`。
  - 基础结构：`schema/kind/sentAt/channel/human/debug`。
  - Web Push 会额外附带顶层 `title/body`，用于 Service Worker 直接展示通知。
  - 文本渲染按通道能力：Telegram/Email 带代码块，Web Push 仅自然语言（无代码块）。

### 7) GitHub Packages (GHCR) integration

| 方法 | 路径 | 鉴权 | 用途 | 关键状态码 |
| --- | --- | --- | --- | --- |
| GET | `/api/github-packages/settings` | 受保护 | 读取 GHCR webhook 配置（PAT 掩码） | `200` `401` |
| PUT | `/api/github-packages/settings` | 受保护 | 更新 GHCR webhook 配置 | `200` `400` `401` |
| GET | `/api/github-packages/repos` | 受保护 | 仓库分页列表与筛选 | `200` `401` |
| POST | `/api/github-packages/repos/selected` | 受保护 | 设置单仓库 selected | `200` `400` `401` |
| POST | `/api/github-packages/repos/delete` | 受保护 | 删除单仓库跟踪 | `200` `400` `401` |
| POST | `/api/github-packages/repos/bulk-selected` | 受保护 | 批量设置 selected | `200` `400` `401` |
| POST | `/api/github-packages/targets/add` | 受保护 | 添加 target（repo/owner 输入） | `200` `400` `401` |
| POST | `/api/github-packages/targets/remove` | 受保护 | 删除 target | `200` `400` `401` |
| POST | `/api/github-packages/resolve` | 受保护 | 解析 repo/owner 输入并返回仓库候选 | `200` `400` `401` `422` |
| GET | `/api/github-packages/webhook/overview` | 受保护 | GHCR webhook 状态聚合（repo + job） | `200` `401` |
| GET | `/api/github-packages/webhook/deliveries/events` | 受保护 | GHCR webhook 收件箱事件流（SSE） | `200` `401` |
| POST | `/api/github-packages/webhook/sync-all` | 受保护 | 触发全量 webhook 状态同步（复用未完成任务） | `200` `400` `401` |
| POST | `/api/github-packages/webhook/sync-repo` | 受保护 | 触发单仓库 webhook 状态同步（同仓库未完成任务复用） | `200` `400` `401` `404` `409` |
| POST | `/api/github-packages/sync` | 受保护 | 与 GitHub webhook 状态同步 | `200` `400` `401` |

#### GHCR webhook deliveries SSE

- `GET /api/github-packages/webhook/deliveries/events` 返回 `text/event-stream`，事件名固定为 `github_packages_delivery_event` 与 `github_packages_delivery_events_error`。
- 支持 query `afterId` 与 `Last-Event-ID` 续传；服务端取两者最大值作为 cursor。
- 未提供 cursor 时，默认 tail-follow：从当前最新 delivery event id 开始，仅追随后续新事件。
- 建议前端在收到 delivery 事件或 error 事件后重新请求当前收件箱列表，以保持分页、筛选和 summary 一致。

### 8) Web Push / Webhooks / Deploy checks

| 方法 | 路径 | 鉴权 | 用途 | 关键状态码 |
| --- | --- | --- | --- | --- |
| POST | `/api/web-push/subscriptions` | 受保护 | 创建/更新 Web Push 订阅 | `200` `400` `401` |
| DELETE | `/api/web-push/subscriptions` | 受保护 | 删除 Web Push 订阅 | `200` `400` `401` |
| POST | `/api/webhooks/trigger` | Webhook Secret | 外部触发 check/update 任务（`action=update` 必须显式携带 `targets[]`） | `200` `400` `401` |
| POST | `/api/webhooks/github-packages` | GitHub Signature | 接收 GH package webhook，并优先触发命中服务的 `check.service`；零命中时回退到 1 个 discovery | `200` `202` `400` `401` |
| GET | `/api/deploy-check/report` | 受保护 | 返回部署预检报告快照；有缓存时可带 `refreshing=true`，无缓存或刷新未就绪时返回 `202 pending` | `200` `202` `401` |
| POST | `/api/deploy-check/report/refresh` | 受保护 | 仅触发 deploy-check report 后台刷新并返回 `pending` envelope | `202` `401` |
| GET | `/api/deploy-welcome` | 受保护 | 查询 deploy welcome 状态 | `200` `401` |
| PUT | `/api/deploy-welcome` | 受保护 | 更新 deploy welcome 状态 | `200` `400` `401` |

---

## Supervisor API（base path 默认 `/supervisor`）

| 方法 | 路径 | 鉴权 | 用途 | 关键状态码 |
| --- | --- | --- | --- | --- |
| GET | `/supervisor/health` | 受保护 | Supervisor 健康探针（受保护） | `200` `401` |
| GET | `/supervisor/version` | 受保护 | Supervisor 元信息（`version` + `repository` + `developerName` + `developerUrl`） | `200` `401` |
| GET | `/supervisor/self-upgrade` | 受保护 | 查询当前自升级状态 | `200` `401` |
| POST | `/supervisor/self-upgrade` | 受保护 | 发起自升级（dry-run/apply） | `200` `400` `401` `409` |
| POST | `/supervisor/self-upgrade/rollback` | 受保护 | 回滚当前操作 | `200` `400` `401` |
| GET | `/supervisor/favicon.png` | 公开 | UI favicon | `200` |
| GET | `/supervisor/` | 受保护 | Supervisor UI 页面 | `200` `401` |

- `GET /supervisor/self-upgrade` 在 `state=running` 时会返回可选字段 `request`（`mode` + `rollbackOnFailure`），用于页面恢复当前运行按钮状态；空闲/历史状态下该字段可缺省。

---

## 示例请求

### 触发全量检查

```bash
curl -X POST \
  -H 'Content-Type: application/json' \
  -H 'X-Forwarded-User: ops' \
  -d '{"scope":"all"}' \
  http://127.0.0.1:50883/api/checks
```

### 外部 webhook 触发 update

```bash
curl -X POST \
  -H 'Content-Type: application/json' \
  -H 'X-Dockrev-Webhook-Secret: change-me' \
  -d '{"action":"update","scope":"stack","stackId":"stk_xxx","targets":[{"serviceId":"svc_web","targetTag":"latest","targetDigest":"sha256:abc123","pullTags":["v1.1.2"]}],"allowArchMismatch":false,"backupMode":"inherit"}' \
  http://127.0.0.1:50883/api/webhooks/trigger
```

> 说明：`POST /api/webhooks/trigger` 在 `action=update` 时会拒绝未携带 `targets[]` 的旧 payload，返回 `400 invalid_argument`。
> webhook update 同样支持 `scope=service`，但仍需显式提供 `serviceId`，并在 `targets[]` 中给出对应 `{ serviceId, targetTag, targetDigest, pullTags }`。

### 查询 supervisor 状态

### 分页查询任务

`GET /api/jobs` 支持不透明 `cursor`、`limit`（默认 `100`，最大 `200`）、`type`（逗号分隔）、`status`、`stackId` 与 `serviceId`。响应按 `createdAt DESC, id DESC` 稳定排序，并在有下一页时返回 `nextCursor`；无效游标返回 `400 invalid_jobs_cursor`。

```bash
curl -H 'X-Forwarded-User: ops' \
  http://127.0.0.1:50883/supervisor/self-upgrade
```
