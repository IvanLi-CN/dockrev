---
title: 故障排查
description: Dockrev 常见问题的定位路径与修复建议。
---

# 故障排查

## 1) 页面显示 401 / 无法进入功能页

排查项：

- 认证方案是否与意图一致（`DOCKREV_AUTH_MODE`）
- `forward`：是否注入了 `DOCKREV_AUTH_FORWARD_HEADER_NAME` 指定的用户头，启用组鉴权时是否同时注入了 `DOCKREV_AUTH_GROUP_HEADER_NAME` 指定的组头
- `oidc`：登录会话是否仍然有效，supervisor 是否与 API 共用同一个 `DOCKREV_DB_PATH` 与相同的 `DOCKREV_AUTH_OIDC_ISSUER`
- `DOCKREV_AUTH_ALLOWED_USER` / `DOCKREV_AUTH_ALLOWED_GROUP` 是否与当前身份匹配

立即处理：

1. 确认 `DOCKREV_AUTH_MODE` 与想启用的认证方案一致（`forward`、`oidc`、`public` 之一）。
2. 确认 `DOCKREV_AUTH_ALLOWED_USER` / `DOCKREV_AUTH_ALLOWED_GROUP` 至少配置一个（`forward` 与 `oidc`），且与当前身份命中其一。
3. 若是 `401 auth_required`，说明没有可用身份：`forward` 下在网关补齐 `DOCKREV_AUTH_FORWARD_HEADER_NAME`（默认 `X-Forwarded-User`），必要时再补齐 `DOCKREV_AUTH_GROUP_HEADER_NAME`（默认 `Remote-Groups`）；`oidc` 下检查登录会话是否有效并重新登录。
4. 若是 `403 forbidden`，说明身份已到达但不属于允许名单：核对允许名单取值；`oidc` 下还要确认身份提供方下发了 `DOCKREV_AUTH_OIDC_USER_CLAIM` 或 `DOCKREV_AUTH_OIDC_GROUPS_CLAIM` 指定的 claim（取决于你配置的是用户还是组）。会话保存的是登录时的 claim 快照，所以改完名单或组之后该浏览器必须重新登录才会生效。
5. 刷新后仍未通过，查看网关与 Dockrev 日志中的请求头透传或登录会话情况。

## 2) 自动发现不到 compose 项目

排查项：

- 容器是否包含 `com.docker.compose.project` 与 `config_files` 标签
- `config_files` 绝对路径是否在 dockrev 容器内同路径可读
- 是否存在 Dockrev 自生成的 override 文件未挂载，例如位于绝对 `DOCKREV_SUPERVISOR_STATE_PATH` 同目录的 `self-upgrade.override.yml`，或 `/tmp/dockrev-override-<project>-<ulid>.yml`
- 用户自己维护的额外 compose / override 文件是否仍然存在且已挂载

立即处理：

1. 在宿主机检查容器标签是否存在 compose 信息。
2. 确认 `config_files` 路径已“同绝对路径只读挂载”到 Dockrev 容器。
3. 若唯一缺失文件是 Dockrev 自生成的 override 文件（如位于 `dockrev` 与 `supervisor` 共享的绝对 `DOCKREV_SUPERVISOR_STATE_PATH` 同目录下的 `self-upgrade.override.yml`，或 `/tmp/dockrev-override-<project>-<ulid>.yml`），重跑 discovery scan，Dockrev 会回退到仍可读的稳定 compose 文件。
4. 若服务已停止但保存的全部 Compose 文件仍可读且可解析，discovery 会显示 `stopped` 而非归档；从对应 Stack 详情使用现有“启动”操作即可。
5. 只有全部保存文件均不存在时才会自动归档。若只有部分缺失、权限/I-O 错误或解析错误，项目会保持 `invalid`；先恢复文件或修复同绝对路径挂载，再重跑 discovery。人工归档不会被扫描解除。

## 3) Check 频繁失败或变慢

排查项：

- registry 是否触发 `429`
- 重试参数是否过小
- 是否网络受限 / 凭据失效

立即处理：

1. 先确认镜像仓库凭据是否过期。
2. 遇到 `429` 时，先确认 Docker 登录态与上游限额；必要时调大 `DOCKREV_REGISTRY_RATE_LIMIT_COOLDOWN_SECONDS`，让 host 冷却窗口覆盖限额恢复周期。
3. 对单服务执行 check，对比全量 check 判断是否为局部仓库问题。

## 4) GHCR webhook 未触发扫描

排查项：

- 回调 URL 是否公网 HTTPS 可达
- GitHub webhook delivery 是否到达
- 签名头 `X-Hub-Signature-256` 是否匹配
- repo 是否处于“已选中跟踪”状态
- Queue 中是否已经出现命中服务的 `check.service`（零命中才会回退到 discovery）

立即处理：

1. 在设置页确认：已启用、PAT 已保存（掩码可见）、已跟踪仓库数 > 0。
2. 同步 webhook 后确认结果是 `created/updated/noop`，无 `error/conflict`。
3. 在 GitHub 仓库 Webhooks 查看最近 delivery，检查状态码与响应体。
4. 若 delivery 已返回 `200` 但 candidate 没刷新，查看对应 `check.service` job logs；升级后 digest-only 服务记录也应被正常检查，而不是报 `invalid image ref`。

## 5) 自升级按钮不可用

排查项：

- `/supervisor/self-upgrade` 是否可达
- `forward` 下 Forward Auth 是否同时传到 supervisor 路径；`oidc` 下 supervisor 的 `DOCKREV_DB_PATH` 与 `DOCKREV_AUTH_OIDC_ISSUER` 是否与 API 一致
- `DOCKREV_SUPERVISOR_TARGET_IMAGE_REPO` 是否配置正确

立即处理：

1. 直接请求 `/supervisor/self-upgrade`，确认返回 `200`。
2. 若 401，`forward` 下修复 supervisor 路径的 Forward Auth 透传，`oidc` 下核对 supervisor 与 API 是否共用同一份 `DOCKREV_DB_PATH` 与相同的 `DOCKREV_AUTH_OIDC_ISSUER`；若 403，说明身份已到达但不在 supervisor 的允许名单内，核对 `DOCKREV_AUTH_ALLOWED_USER` / `DOCKREV_AUTH_ALLOWED_GROUP`（`oidc` 下还需确认身份提供方下发了相应 claim）。
3. 校验 `DOCKREV_IMAGE_REPO` 与 `DOCKREV_SUPERVISOR_TARGET_IMAGE_REPO` 是否一致。

## 6) Job 卡住 running

排查项：

- Queue 中是否存在同 scope 互斥任务
- 重启后是否自动恢复为 failed（startup recovery）
- 查看 job logs 判断阻塞阶段

立即处理：

1. 先看是否存在同 scope 互斥任务未结束。
2. 对卡住任务记录日志后重启服务，观察是否按恢复策略转为 failed。
3. 若持续复现，保留 job logs 并按 scope 缩小到单服务复测。
