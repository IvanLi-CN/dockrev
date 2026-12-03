# Dockrev Compose 项目自动发现（Auto-Discovery）

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

Dockrev 原先需要在 UI 手工注册 Compose stack（填写“容器内可见的绝对路径”compose 文件），该流程容易漏注册、路径填错，新增项目还需额外运维介入。本规范要求 Dockrev 启动后自动发现本机由 Docker Compose 启动的项目并自动注册为 Stack，实现“开箱即见”，同时保持鉴权与网络暴露策略不变。

## 目标 / 非目标

### Goals

- Dockrev 启动后自动发现 Compose 项目并自动注册为 Stack，无须手工录入 compose 路径。
- 自动发现作为基础能力**必须启用**（无开关）。
- 安全边界不变：不放宽鉴权、不新增对外暴露端口、不猜测/推断路径。
- 提供归档（archive）/恢复（restore）能力：允许将 discovered project、stack、service 从主视图收纳隐藏，并可在 UI 中恢复。

### Non-goals

- 不自动修改 compose 文件内容。
- 不自动执行更新/回滚/备份（仅发现、注册/同步）。
- 不推断缺失的 compose 路径：无可靠证据则不注册。
- 不提供手动创建 stack（手工注册 composeFiles）能力；实现阶段移除相关 UI 与 API。

## 范围（Scope）

### In scope

- 通过 Docker Engine API（经 docker-socket-proxy）列容器并按 Docker Compose labels 聚合项目。
- `config_files` 解析与规范化、注册/同步策略、注册前 fail-closed 校验。
- 周期性扫描（默认 `60s`，可配置）、`missing` 判定、重启自动归档、手动归档/恢复。
- discovery HTTP API、Discovery runtime 配置、发现元数据持久化。
- Web UI：立即发现/重新同步入口、未注册项目聚合组、Archived 视图。

### Out of scope

- 反代/入口变更：仍经 Traefik/Authelia 等既有入口访问。
- 对非 Compose 启动的容器做推断注册。

## 需求（Requirements）

### MUST

- 项目唯一键为 `com.docker.compose.project`，用于去重与绑定 stack。
- 发现来源：经 Docker Engine API 列出容器后按 labels 聚合：`com.docker.compose.project`、`com.docker.compose.project.config_files`（关键，compose 文件路径列表）；`com.docker.compose.project.working_dir` 仅用于可选诊断。
- `config_files` 解析：支持逗号/换行分隔；trim、去空、去重且**保序不排序**；仅接受以 `/` 开头的绝对路径，相对路径一律拒绝（跳过注册/同步并记录原因）。
- 注册/同步策略：
  - Stack 不存在时创建：`name` 默认等于 `project`（不支持手动改名）；`compose.composeFiles` = 解析后的 `config_files`；`compose.envFile` 不自动推断（可为空）。
  - Stack 已存在时，仅当 `config_files` 发生变化且新路径均可读/可解析时，才更新 `composeFiles`。
- 注册前校验（fail-closed）：每个 compose 文件在容器视角存在且可读，且内容能被 Dockrev compose parser 解析出至少一个可用 service（至少可提取 service 列表/镜像信息）。
- 移除手动注册：删除 `POST /api/stacks`，并在 DB migration 清理历史 stack-bound 数据。
- 扫描与生命周期：后台周期扫描（默认 `60s`，可配置）；增量处理（仅新项目/路径变更/状态变更）；一轮未见即 `missing`。
  - 进程未重启前：UI 可见并展示 `missing` 标记。
  - 进程重启后：主视图默认隐藏，实现为自动归档（`archived=true`，原因 `auto_archive_on_restart`）。
- 归档语义：不做硬删除，“隐藏/收纳/归档”统一为 `archived=true`（可恢复）；范围覆盖 discovered project、stack、service（不限制 active/missing/invalid）；归档对象仍参与 check/update 计算，但不发送通知。
- 归档的 discovered project 在后续扫描再次观察到 `status=active` 时，服务端自动置 `archived=false` 并恢复展示。
- UI/运维入口：
  - “无 Stack 的项目”统一聚合到一个组（如 “Discovered (unregistered)”），而非每个项目独立视图/页面。
  - 提供 Archived/归档箱入口：archived stacks 按 stack 成组展示（stack 行 + services 数量/更新数量）并可一键恢复；archived services 按所属 stack 成组展示。
  - 提供“立即发现/重新同步”按钮，返回摘要（新增/更新/跳过/失败及原因）。
  - 可观测：每轮扫描耗时、发现数、变更数；失败必须有可操作提示（如宿主机路径未按同路径只读挂载）。
- 安全：不改变任何 API 鉴权逻辑（无 forward header 且 `DOCKREV_AUTH_ALLOW_ANONYMOUS_IN_DEV=false` 时返回 `401`）；最小化 docker-socket-proxy 权限（至少读取容器与 labels `/containers`，事件驱动可选 `/events`）；不新增对外端口暴露。

## 行为规格

### HTTP API

| 接口 | 变更 | 说明 |
| --- | --- | --- |
| `POST /api/discovery/scan` | New | UI “立即发现/重新同步”，返回摘要 |
| `GET /api/discovery/projects` | New | “无 Stack 的项目”聚合组数据源 |
| `POST /api/discovery/projects/{project}/archive` | New | 归档 discovered project |
| `POST /api/discovery/projects/{project}/restore` | New | 恢复 discovered project |
| `POST /api/stacks/{stack_id}/archive` / `restore` | New | 归档/恢复 stack（主视图隐藏/恢复） |
| `POST /api/services/{service_id}/archive` / `restore` | New | 归档/恢复 service |
| `POST /api/stacks` | Delete | 移除手动注册 |
| `GET /api/stacks` | Modify | 增加 archived filter（query） |
| `GET /api/stacks/{stack_id}` | Modify | 返回 service archived 状态用于恢复 |

### 运行时配置与持久化

- Discovery runtime config（env）：扫描 `interval` / limits，契约见 `docs/plan/0007:dockrev-compose-auto-discovery/contracts/config.md`。
- 发现元数据持久化：存储 `project`、`lastSeen`、冲突/失败原因，schema delta 见 `contracts/db.md`。

### 失败与提示

- `config_files` 不可读/不可解析时不创建、不更新 stack，返回并记录原因，提示“需把宿主机路径以只读同路径挂载进容器”。
- 该项目仍出现在未注册项目聚合组中，并附带 reason。

## 验收标准

- Given Dockrev 已部署且 docker-socket-proxy 可用、存在一个由 `docker compose up -d` 启动的项目，When 自动发现运行，Then 60 秒内 `GET /api/stacks` 出现对应 stack，且无须手工注册。
- Given 新启动一个产生 compose labels 的项目，When 下一轮 discovery 扫描到来，Then 在一个扫描周期内自动注册为新的 stack。
- Given 发现到的 `config_files` 在容器内不可读（如缺少宿主机路径挂载），When 尝试注册/同步，Then 不创建/不更新 stack，返回/记录可操作原因，且该项目在 UI 未注册聚合组中可见（含 reason）。
- Given 项目曾被发现并注册，但当前无任何容器，When 扫描运行，Then 标记为 `missing`；进程未重启前 UI 可见且有 `missing` 标记；进程重启后默认不在主视图展示（仍可通过日志/接口排障）。
- Given discovered project 处于 `missing/invalid`，When 用户执行归档，Then `GET /api/discovery/projects` 返回 `archived=true`，且主视图默认不再展示该项目。
- Given discovered project 当前为 `archived=true`，When 后续扫描再次观察到其 `status=active` 容器，Then 服务端自动置 `archived=false` 并恢复在聚合组中展示。
- Given stack 或 service 被归档，When 在 Archived 视图点击恢复，Then 对应 `.../restore` API 成功，且该对象重新出现在主视图。
- Given active stack 或 active service，When 用户执行归档，Then 该对象从主视图隐藏，且在 Archived 视图中可见并可恢复。
- Given 某个 stack 被归档，When 打开 Archived 视图，Then 该 stack 以成组形式展示（stack 行 + 其 services 数量/更新数量），并可一键恢复。
- Given service 已被归档且镜像存在可更新版本，When 完成一次 check，Then “有更新的服务数量”包含该 service，且不发送任何通知（webhook/telegram/email/webpush）。
- Given 未携带 forward header 请求 `GET /api/stacks` 且 `DOCKREV_AUTH_ALLOW_ANONYMOUS_IN_DEV=false`，Then 返回 `401`。
- Given 通过域名入口（如 Traefik/Authelia）访问，When 验证 discovery 功能，Then Dockrev 未对宿主机暴露额外端口。
- Given 已升级到包含本实现的版本（含 DB migration），When 启动完成，Then 不再提供手动注册 stack 入口（UI 与 `POST /api/stacks`），历史手动注册数据按约定清理。

## 验证

- Rust unit tests：`config_files` 解析与规范化（逗号/换行分隔、trim、去重、绝对路径校验）；discovered project 状态机（`active ↔ missing`、归档自动解除/自动归档）；compose 文件校验的错误分类与可操作提示。
- Rust integration tests（现有 runner fake 或最小 docker 场景）：有效 compose labels → 创建 stack 并写入 composeFiles；compose 文件不可读 → 不创建 stack 且返回可操作 reason；restart auto-archive 在启动阶段标记 archived。
- Quality checks：`cargo fmt`、`cargo clippy -D warnings`、`cargo test`；Web 沿用仓库既有 lint/typecheck/build 口径，不新增工具链。

## 参考

- `crates/dockrev-api/src/discovery.rs`
- `crates/dockrev-api/src/api/discovery_routes.rs`
- `crates/dockrev-api/src/api/stacks.rs`
- `crates/dockrev-api/src/config.rs`
- `crates/dockrev-api/src/main.rs`
- `web/src/pages/OverviewPage.tsx`
- `web/src/pages/ServicesPage.tsx`
- `web/src/pages/StackDetailPage.tsx`
- `docs/plan/0007:dockrev-compose-auto-discovery/contracts/http-apis.md`
- `docs/plan/0007:dockrev-compose-auto-discovery/contracts/config.md`
- `docs/plan/0007:dockrev-compose-auto-discovery/contracts/db.md`
- `docs/plan/0007:dockrev-compose-auto-discovery/ui/overview.svg`
- `docs/plan/0007:dockrev-compose-auto-discovery/ui/services.svg`
- `docs/plan/0007:dockrev-compose-auto-discovery/ui/service-detail.svg`
- `docs/plan/0007:dockrev-compose-auto-discovery/ui/preview.html`
- `docs/plan/0007:dockrev-compose-auto-discovery/PLAN.md`（pending delete approval）
