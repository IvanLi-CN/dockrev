---
title: 配置参考
description: Dockrev API 与 Supervisor 运行参数说明。
---

# 配置参考

## 生产必填（先配这 7 项）

1. `DOCKREV_AUTH_MODE`（`forward` | `oidc` | `public`：一次部署只启用一种认证方案，必须显式声明；未设置或取值非法时启动失败）
2. `DOCKREV_AUTH_FORWARD_HEADER_NAME`（仅 `forward`，与入口用户头保持一致）
3. `DOCKREV_AUTH_GROUP_HEADER_NAME`（仅 `forward`；如使用组鉴权，需与入口组头保持一致）
4. `DOCKREV_AUTH_ALLOWED_USER` 或 `DOCKREV_AUTH_ALLOWED_GROUP`（`forward` 与 `oidc` 至少配置一个，`public` 不需要）
5. `DOCKREV_DB_PATH`（指向持久卷）
6. `DOCKREV_SUPERVISOR_STATE_PATH`（指向持久卷）
7. `DOCKREV_IMAGE_REPO`（与你实际部署的 Dockrev 镜像仓库一致）

`DOCKREV_AUTH_MODE=oidc` 还需要 `DOCKREV_AUTH_OIDC_ISSUER`、`DOCKREV_AUTH_OIDC_CLIENT_ID`、`DOCKREV_AUTH_OIDC_CLIENT_SECRET` 与 `DOCKREV_AUTH_OIDC_REDIRECT_URL`；supervisor 还需要指向同一份数据库的 `DOCKREV_DB_PATH`，以及取值相同的 `DOCKREV_AUTH_OIDC_ISSUER`。

## API 核心配置（`dockrev-api`）

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `DOCKREV_HTTP_ADDR` | `0.0.0.0:50883` | API 监听地址 |
| `DOCKREV_DB_PATH` | `./data/dockrev.sqlite3` | SQLite 文件路径 |
| `DOCKREV_DOCKER_CONFIG` | 空 | Docker `config.json` 文件路径；Dockrev 会在 update job 中自动桥接为临时 Docker CLI 配置目录，若路径本身就是 `config.json` 还会一并复制 Docker contexts 元数据 |
| `DOCKREV_COMPOSE_BIN` | `docker-compose` | Compose 命令选择 |
| `DOCKREV_AUTH_MODE` | 必填 | 认证方案；取值为 `forward`、`oidc`、`public` 之一，未设置或取值非法时启动失败 |
| `DOCKREV_AUTH_FORWARD_HEADER_NAME` | `X-Forwarded-User` | Forward Auth 用户头名（仅 `forward`） |
| `DOCKREV_AUTH_GROUP_HEADER_NAME` | `Remote-Groups` | Forward Auth 组头名（仅 `forward`） |
| `DOCKREV_AUTH_ALLOWED_USER` | 空 | Dockrev 允许的单个用户名（`forward` 与 `oidc` 共用） |
| `DOCKREV_AUTH_ALLOWED_GROUP` | 空 | Dockrev 允许的单个组名（`forward` 与 `oidc` 共用） |
| `DOCKREV_AUTH_ALLOW_ANONYMOUS_IN_DEV` | `false` | 仅 `forward` 生效的开发期逃生口；`oidc` 与 `public` 模式下忽略 |
| `DOCKREV_AUTH_OIDC_ISSUER` | 必填（`oidc`） | 身份提供方 issuer，必须为 `https://`（仅 loopback 允许 `http://`）；经 `<issuer>/.well-known/openid-configuration` 发现 |
| `DOCKREV_AUTH_OIDC_CLIENT_ID` | 必填（`oidc`） | OIDC 客户端 ID |
| `DOCKREV_AUTH_OIDC_CLIENT_SECRET` | 必填（`oidc`） | OIDC 客户端密钥 |
| `DOCKREV_AUTH_OIDC_REDIRECT_URL` | 必填（`oidc`） | 在身份提供方注册的回调地址，固定为 `<公开地址>/api/auth/callback`，必须为 `https://`（仅 loopback 允许 `http://`），不从实例公开地址推导 |
| `DOCKREV_AUTH_OIDC_USER_CLAIM` | `preferred_username` | 用户名 claim 名 |
| `DOCKREV_AUTH_OIDC_GROUPS_CLAIM` | `groups` | 组 claim 名 |
| `DOCKREV_SELF_UPGRADE_URL` | `/supervisor/` | UI 中“升级 Dockrev”跳转地址 |
| `DOCKREV_IMAGE_REPO` | `ghcr.io/ivanli-cn/dockrev` | 用于识别 Dockrev 自身服务 |
| `DOCKREV_SUPERVISOR_STATE_PATH` | 空 | 可选；若要让 discovery 识别 Dockrev 自生成的 `self-upgrade.override.yml`，这里必须与 supervisor 使用同一个绝对路径 |
| `DOCKREV_MANAGED_OVERRIDE_DIR` | DB 同级目录 | 受管、持久化的 image-only Compose provenance 目录；必须是容器内绝对路径 |
| `DOCKREV_WEBHOOK_SECRET` | 空 | `/api/webhooks/trigger` 共享密钥 |
| `DOCKREV_HOST_PLATFORM` | 空 | 覆盖主机平台（如 `linux/amd64`） |
| `DOCKREV_DISCOVERY_INTERVAL_SECONDS` | `60` | 自动发现周期 |
| `DOCKREV_DISCOVERY_MAX_ACTIONS` | `200` | 扫描返回动作上限 |

说明：

- `DOCKREV_AUTH_ALLOW_ANONYMOUS_IN_DEV` 默认 `false`，且只在 `DOCKREV_AUTH_MODE=forward` 下生效；它是开发期逃生口，不是可部署的鉴权路径，`oidc` 与 `public` 模式下被忽略。
- `DOCKREV_AUTH_ALLOWED_USER` 与 `DOCKREV_AUTH_ALLOWED_GROUP` 各只接受一个值，由 `forward` 与 `oidc` 共用；两者同时配置时，Dockrev 采用“用户或组命中其一即可通过”，需要多名管理员时只能依赖组。
- `401 auth_required` 表示没有可用身份（`identity_missing` / `authz_config_missing`）；`403 forbidden` 表示身份已确认但不是管理员（`authz_not_administrator`）；两者都会让全部功能不可用。
- 匿名公共面为 `GET /api/health`、`GET /api/version`、`/api/webhooks/*`，以及 `DOCKREV_AUTH_MODE=oidc` 下的 `GET /api/auth/login`、`GET /api/auth/callback`、`POST /api/auth/logout`；其余 API/UI/`/supervisor/*` 仍由 Dockrev 自己鉴权。
- `DOCKREV_IMAGE_REPO` 配错会导致“升级 Dockrev”入口识别异常。
- 若启用 self-upgrade discovery 回退，`dockrev-api` 与 `dockrev-supervisor` 必须共享同一个绝对 `DOCKREV_SUPERVISOR_STATE_PATH`，并把对应目录以相同绝对路径挂载进 `dockrev` 容器。
- Supervisor state 挂载契约与更新 provenance 是两类问题：更新使用持久化受管 override，历史删除的 `/tmp/dockrev-override-*.yml` 会保留为可操作告警，不能靠重扫隐藏。

## 检查与重试参数

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `DOCKREV_REGISTRY_RETRY_MAX_ATTEMPTS` | `3` | 429 重试次数 |
| `DOCKREV_REGISTRY_RETRY_BASE_MS` | `250` | 退避基数 |
| `DOCKREV_REGISTRY_RETRY_MAX_MS` | `2000` | 退避上限 |
| `DOCKREV_REGISTRY_RATE_LIMIT_COOLDOWN_SECONDS` | `21600` | registry 429 后的 host 冷却时间 |
| `DOCKREV_DEPLOY_CHECK_LOCAL_COMMAND_TIMEOUT_SECONDS` | `12` | 本地探测超时 |

固定策略（非环境变量）：

- Check 并发固定为 `7`
- Worker 启动错峰固定 `1s`
- Registry host 并发固定 `7`

调参建议：

- 经常遇到 `429`：降低检查频率，确认 Docker 登录状态；Dockrev 会在已知运行 digest 时用 Docker Hub `HEAD` manifest 探测减少 pull 配额消耗，并在 429 后进入 host 冷却。
- 目标 registry 响应慢：提高 `DOCKREV_REGISTRY_RETRY_MAX_MS`（保持 >= `BASE_MS`）。

## Supervisor 配置（`dockrev-supervisor`）

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `DOCKREV_SUPERVISOR_HTTP_ADDR` | `0.0.0.0:50884` | Supervisor API 地址 |
| `DOCKREV_SUPERVISOR_BASE_PATH` | `/supervisor` | 挂载路径 |
| `DOCKREV_AUTH_MODE` | 必填 | 认证方案，必须与 API 一致 |
| `DOCKREV_DB_PATH` | `./data/dockrev.sqlite3`（`oidc` 必填） | 指向 API 共用的同一份 SQLite；`oidc` 下只读校验登录会话，缺该变量直接启动失败 |
| `DOCKREV_AUTH_OIDC_ISSUER` | 必填（`oidc`） | 必须与 API 的取值一致；会话记录的 issuer 不一致时 supervisor 一律拒绝该会话 |
| `DOCKREV_AUTH_FORWARD_HEADER_NAME` | `X-Forwarded-User` | Supervisor 读取的 Forward Auth 用户头名 |
| `DOCKREV_AUTH_GROUP_HEADER_NAME` | `Remote-Groups` | Supervisor 读取的 Forward Auth 组头名 |
| `DOCKREV_AUTH_ALLOWED_USER` | 空 | Supervisor 允许的单个用户名；`oidc` 下与 `_GROUP` 至少配置一项 |
| `DOCKREV_AUTH_ALLOWED_GROUP` | 空 | Supervisor 允许的单个组名；`oidc` 下与 `_USER` 至少配置一项 |
| `DOCKREV_AUTH_ALLOW_ANONYMOUS_IN_DEV` | `false` | 仅 `forward` 生效的开发期逃生口；`oidc` 与 `public` 模式下忽略 |
| `DOCKREV_SUPERVISOR_TARGET_IMAGE_REPO` | `ghcr.io/ivanli-cn/dockrev` | 自升级目标镜像仓库 |
| `DOCKREV_SUPERVISOR_TARGET_CONTAINER_ID` | 空 | 覆盖自动匹配容器 |
| `DOCKREV_SUPERVISOR_DOCKER_HOST` | 空 | Docker endpoint |
| `DOCKREV_SUPERVISOR_COMPOSE_BIN` | `docker-compose` | Compose 命令选择 |
| `DOCKREV_SUPERVISOR_STATE_PATH` | 官方 Compose 为 `/supervisor-state/self-upgrade.json` | 状态文件路径；设置时必须是绝对路径且父目录可读 |

## 生产基线建议

- 显式声明认证方案：`DOCKREV_AUTH_MODE=forward`（或 `oidc`、`public`），一次部署只用一种
- `forward` 下固定 Forward Auth 头并由入口网关注入
- 使用持久卷保存 DB 与 supervisor state
- 直接挂载 Docker Unix socket：`/var/run/docker.sock:/var/run/docker.sock`；不要把 Dockrev 的 Docker CLI 访问依赖放在会随 Dockrev 更新链路重建的 proxy 容器上
- 修改配置后，以命中 allowlist 的身份执行 `GET /api/deploy-check/report` 与 `GET /supervisor/health` 做回归核验
