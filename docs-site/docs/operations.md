---
title: 运维手册
description: Dockrev 生产运维、备份恢复与升级回滚。
---

# 运维手册

## 日常巡检（建议每天）

1. 匿名检查 `/api/health` 与 `/api/version`。
2. 以命中 allowlist 的身份检查 `/api/deploy-check/report` 与 `/supervisor/health`。
3. 查看 Queue 是否存在长时间 `running` 任务。
4. 若启用 GHCR webhook，确认最近 delivery 无连续失败。

## 运行健康检查

- 匿名健康：`GET /api/health`、`GET /api/version`
- 运维预检：`GET /api/deploy-check/report`
- Supervisor 健康：`GET /supervisor/health`
- 受保护接口的拒绝结论由 `DOCKREV_AUTH_MODE` 决定：`forward` 和 `oidc` 下没有可用身份返回 `401 auth_required`（`identity_missing` 或 `authz_config_missing`），身份已确认但不是管理员返回 `403 forbidden`（`authz_not_administrator`）；`public` 下不产生认证结论。把这些结论当作应用边界信号，不要误判为网关故障。

## 备份策略

建议至少备份：

1. SQLite 数据文件（`DOCKREV_DB_PATH`）
2. Supervisor 状态文件（`DOCKREV_SUPERVISOR_STATE_PATH`）
3. 部署 compose 与环境配置

## 备份执行建议

- 低峰期执行
- 先暂停高风险更新任务
- 备份后做一次快速恢复演练

示例（按你的路径调整）：

```bash
cp /data/dockrev.sqlite3 /backup/dockrev.sqlite3.$(date +%F-%H%M%S)
cp /data/supervisor/self-upgrade.json /backup/self-upgrade.json.$(date +%F-%H%M%S)
```

## 恢复流程

1. 停止 Dockrev 与 Supervisor
2. 恢复 DB 与状态文件
3. 启动服务
4. 通过 Queue 与 Overview 核对状态一致性

## 升级与回滚策略

- 常规升级：更新镜像 tag 后 `docker compose up -d`
- 自升级：通过 supervisor API 执行 apply 或 rollback
- 失败回滚：优先恢复到前一稳定镜像 + 最近可用 DB 备份

### Traefik 在线服务的零停机约束

- Dockrev 标准 apply 不会自动提供零停机切换策略。
- 如果某个 compose service 带有 Traefik router rule（例如 `traefik.http.routers.*.rule`），普通 compose recreate 仍可能让旧实例先退出、新实例后接流量，导致入口出现 404/空窗。
- 这类场景需要运维侧自行设计零停机切换流程；Dockrev 只负责常规镜像更新与失败回滚。

推荐手工流程：

1. 预置 blue/green 双槽位。
2. 先拉起新槽位并完成健康检查。
3. 再切换 Traefik 活跃路由。
4. 最后回收旧槽位。

最小回滚步骤：

1. 切回上一稳定镜像 tag。
2. `docker compose up -d`。
3. 恢复最近可用 DB/state 备份。
4. 验证 `/api/version` 与关键页面功能。

## 观测建议

- 保留关键 job 日志（check/update/discovery）
- 监控 401、409、500 的异常峰值
- 监控 GHCR webhook 的 delivery 去重行为
- 资源原始样本保留 24 小时；终态任务（`success` / `failed` / `rolled_back`）及其日志保留 30 天，新版本通知积压同样保留 30 天。清理由启动后的周期任务每 60 秒以有界批处理完成，不自动执行 SQLite `VACUUM`。
- 清理终态任务不会删除备份记录：关联的 `backups.job_id` 置为 `NULL`，备份审计与文件保留不变。
- 队列与任务历史使用游标分页：`Queue` 默认 100 条、服务更新记录 20 条；非法游标返回 `400 invalid_jobs_cursor`。
- 任务命令的实时输出是仅内存的 SSE，不写入数据库、不补播；断线或刷新后只能看到持久化的命令与结果摘要。
- 仅在已批准的维护窗口执行 `VACUUM` 回收 SQLite 文件空闲页，并先确认备份和可接受的服务停顿。

## 共享测试机回归（可选）

仓库提供 `scripts/testbox/*.e2e.ts`，用于在共享测试机验证关键行为：

- check 并发与恢复
- version inference SSE 连续性
