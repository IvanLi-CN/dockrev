---
title: 用户使用手册
description: Dockrev 核心页面与日常操作流程。
---

# 用户使用手册

## 页面地图

- `Overview`：全局状态、批量动作入口
- `Services`：服务维度查看与筛选
- `Service Detail`：单服务页面内的概览 / 历史 / 版本 / 监控 / 备份 / 日志 / 设置分区
- `Queue`：任务队列与执行进度
- `Settings`：通知、GHCR webhook、系统设置
- GHCR webhook 设置详解见：[集成指南 -> GitHub Packages (GHCR) Webhook](/integrations#github-packages-ghcr-webhook)

![Services](./assets/services.png)

## 日常操作流程

### 1) 扫描（Discovery）

- 入口：Overview / Services 的“立即扫描”
- 作用：发现 Compose 项目与服务，刷新运行状态

### 2) 检查（Check）

- 入口：服务级或范围级 Check
- 作用：拉取候选版本、更新状态备注

### 3) 预览（Dry-run）

- 入口：Service Detail 的“预览更新”
- 作用：在不实际改动容器的前提下验证目标版本

### 4) 执行更新（Apply）

- 入口：Overview/Services/Service Detail
- 作用：提交更新任务，按 scope 执行

### 5) 自动更新策略

- 入口：Service Detail 的“自动更新策略”，或从 Service Detail 顶部进入 Stack Detail 的“Stack 设置”
- Stack 可配置默认策略；Service 可选择继承、覆盖或禁用
- 规则支持 semver、regex、glob 匹配候选版本或 tag
- 延迟规则同时满足“候选首次发现后的时间门槛”和“当前版本落后 N 个匹配版本”后才会自动执行
- 自动执行只由定时检查和 GHCR webhook 检查触发；UI 手动扫描不会自动部署

### 6) 任务追踪（Queue）

- 查看状态：`running/success/failed`
- 查看日志：按 job 维度逐步定位问题

## 版本推断视图

当 tag 非严格 semver 时，系统会显示 digest 对应的推断版本信息。

![Version inference](./assets/version-inference.png)

## 更新如何判定

- Dockrev 只支持“同 tag 的新 digest”：candidate 表示当前配置 tag 在 registry 上的最新 digest 与运行中 digest 不同，不提供跨 tag 的版本升级。
- 因此 `latest` 这类 floating tag 出现新 digest 也算可更新；列表与预览会显式标出这类同 tag 候选，不把它折叠成“无更新”。
- 提交更新时必须锁定目标 digest。单服务更新由发起方显式提供 `targetTag` 与 `targetDigest`，服务端不再从镜像 label 反推版本 tag；扫描后状态变化会返回 `409 Conflict`，需要重新扫描。
- stack / all 批量更新会先锁定每个服务的 digest，并显式携带 `targetTag`。兼容补拉 tag 只是 warn-only 步骤，不会把已经切到新 digest 的更新误判为失败。
- 批量更新所见即所得：`更新全部 / 更新此 stack` 只提交当前筛选与搜索后仍可见的 actionable 服务；筛选生效时确认弹窗会明确提示“仅更新当前筛选结果”。

## 任务历史与实时日志

- 终端任务（`success` / `failed` / `rolled_back`）保留 30 天，资源采样保留 24 小时；历史压缩 `VACUUM` 属于运维维护窗口内的手动动作，系统不自动执行。
- `Queue` 使用 100 条游标分页，服务详情的更新记录使用 20 条分页。
- 任务详情里的命令运行输出是仅内存的实时 SSE：断线或刷新后只恢复数据库中的命令与结果摘要，不补播原始进度帧；成功的 pull 只保留退出状态。
- 日志工具栏的“显示 EVEN”开关控制 `level=event` 记录，默认关闭，偏好保存在当前浏览器。

## 自升级

- 对 Dockrev 自身服务会显示“升级 Dockrev”入口
- 入口可用性依赖 `GET /supervisor/self-upgrade` 的可达性与鉴权
