# Dockrev：Docker/Compose 更新管理器

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

Dockrev 面向单机 Docker/Compose 环境，提供“可控、可审计、可回滚”的容器更新体验：仅依据镜像 tag 变化提示或触发更新，对 manifest 的 arch 兼容性给出不同提示，并在更新失败时以 digest 强制回滚到已知可用版本。前端为 React + TypeScript Web UI，后端为 Rust。

## 目标 / 非目标

### Goals

- Web UI 展示 stacks/services 的当前镜像（tag + digest）、可用更新（tag + digest）与 arch 匹配结果。
- 支持三种更新范围：单 service/镜像、单 compose stack、全部。
- 支持服务粒度忽略名单，并可在 UI 中配置、启用/禁用、查看生效范围。
- 支持 webhook 触发更新（同样支持 service/stack/all 范围）。
- 支持健康检查与失败回滚（digest），回滚行为可在 UI 配置（超时、是否自动回滚、回滚后是否告警）。
- 通知渠道：Email / Webhook / Telegram / Web Push（Chrome, VAPID）。
- registry 支持 GHCR / Harbor / 自建 registry，凭据只读 `~/.docker/config.json`（volume bind）。
- 鉴权为单用户 Forward Header 模式：反向代理注入，后端只校验并信任来源。

### Non-goals

- 不支持 Kubernetes。
- 不做多租户/多用户权限模型（仅单用户）。
- MVP 不实现“无限制的自动化更新策略语言”（只做少量可配置策略）。
- MVP 不实现复杂镜像签名/供应链校验（可在后续计划补充）。

## 范围（Scope）

### In scope

- Docker Engine 连接（`/var/run/docker.sock`）与容器/镜像信息读取。
- registry 查询：tag 列表/manifest（含 manifest list）解析，得到 digest 与 arch 列表。
- host arch 探测（运行 Dockrev 的宿主机/容器环境）并参与匹配提示。
- 更新执行：记录更新前/更新后 digest；执行拉取与重启；等待 healthcheck 达标；失败时按记录 digest 回滚并复测。
- 持久化：SQLite（运行时 volume）。
- 前端页面：概览、stack 详情、service 详情、忽略规则、通知配置、更新队列/历史与日志。
- Web Push：订阅/退订/发送测试通知。

### Out of scope

- 自动发现所有 compose 文件并自动改写（MVP 以“显式注册 stack”为主；自动发现作为后续增强）。
- 自动创建/管理反向代理与 TLS（由部署方负责）。
- 自动解决镜像 tag 与语义版本（semver）以外的“非结构化版本规则”（仅提示，不做强推断）。

## 需求（Requirements）

### MUST

- “新版本提示”仅依据 tag 是否出现更新，不依赖 GitHub release。
- UI 必须区分并提示：
  - **arch 匹配**：候选 tag 的 manifest 含 host arch（可更新）。
  - **arch 不匹配**：候选 tag 的 manifest 不含 host arch（提示但默认不允许更新，除非用户显式覆盖）。
- 服务列表必须按 docker compose stack 分组显示，并支持分组折叠/展开。
- 支持服务粒度忽略规则：可按 tag（精确/前缀/regex）或 semver 范围表达；忽略后不产生“可更新”提示，但保留可追溯记录。
- 支持 webhook 触发更新（service/stack/all），更新请求必须可审计（谁触发、参数、结果、日志摘要）。
- 健康检查仅使用 Docker healthcheck；对无 healthcheck 的容器：默认允许更新，但**不自动回滚**（仍记录 digest 与告警）。
- 更新前支持临时数据备份（系统设置可启用/禁用，默认启用且失败阻止更新）：
  - 备份面向 compose stack，由 stack 定义备份目标（Docker named volumes + bind mounts）。
  - 启用时，更新任务执行更新前先执行一次备份，并将备份结果写入审计。
  - 备份前必须计算每个 target 的体积：对服务未表态（? / inherit）的目标，超过阈值则跳过（默认 `100MiB`，可在系统设置配置）；对服务显式勾选（☑ / force）的目标不受阈值限制。
  - 服务可对每个备份目标做三态选择：☑（force）强制备份、☐（skip）强制不备份、?（inherit）按系统级默认策略（包含阈值跳过）。
- 回滚策略（服务粒度可配置）：每个服务可配置是否自动回滚（默认有 healthcheck 的服务启用、无 healthcheck 的服务禁用）；自动回滚必须以 digest 为基准，记录 old/new digests 以提供“可复现的回滚”。
- 通知支持 Email / Webhook / Telegram / Web Push（Chrome, VAPID）。
- 凭据仅从 `~/.docker/config.json` 读取，不在 UI 中展示明文 token。
- 鉴权默认要求 Forward Header `X-Forwarded-User`；本地开发模式允许跳过；header 名称允许用环境变量覆盖。

### SHOULD

- 支持“同级别提示”：当前 tag 为 `5.2`、出现 `5.3` 时提示为“同级别更新候选”，允许被忽略或配置提示策略。
- 支持“检查与更新分离”：webhook 可只触发检查（刷新候选版本），或触发执行更新。
- 支持并发控制：同一 stack 同一时刻只允许一个更新任务；不同 stack 可并行（可配置并发上限）。
- 支持可导出的审计记录（JSON 导出或 DB 备份说明）。
- 备份保留策略默认值：每个 stack 仅保留 1 份“最近备份”；一次更新成功且稳定运行 1 小时后自动删除对应备份。

### COULD

- 支持计划任务（cron-like）定期检查与自动更新（UI 明确开启且默认“保守策略”）。
- 支持 registry 事件 webhook（Harbor/GHCR）自动触发检查。
- 支持更新“演练模式”（dry-run：仅计算计划，不执行更新）。

## 行为规格

### 检查与执行分离

- 检查阶段：发现候选 tag、解析 digest、评估 arch、计算忽略规则、生成更新计划。
- 执行阶段：按计划更新、等待 healthcheck、失败回滚、写审计记录、发送通知。
- digest 是回滚与审计的唯一基准；UI 必须能看到“更新前/更新后”的 digest。

### 更新执行

- stack 注册提供 `composeFiles` / `envFile`（容器内绝对路径）。
- 更新执行以 Compose CLI 为主（默认 `docker-compose`，可配置切换到 `docker compose`），执行阶段通过 CLI 完成 `pull` / `up -d`（按 service/stack/all 范围）。
- healthcheck 状态通过 Docker Engine 读取：compose 负责变更，engine 负责观测。
- 更新后 healthcheck 在超时前变为 healthy → 任务 `success`，记录 new digest 与耗时，按配置发送通知。
- healthcheck 超时或变为 unhealthy → 按 old digest 回滚并再次等待 healthcheck，任务状态为 `rolled-back`（或等价），发送失败/回滚通知。

### 备份前置步骤

- 启用时先生成 stack 级备份，再执行更新；默认 fail-closed：备份失败（非跳过）则阻止更新继续。
- 超过阈值被跳过的目标必须在任务日志中标注 `skipped_by_size`。
- 更新成功且相关服务在 1 小时内持续 healthy，达到稳定窗口后删除该次更新关联的备份产物并写入审计。

### 契约（Contract Docs）

- HTTP API：`./contracts/http-apis.md`（UI 调用，含 webhook、推送订阅、更新任务）。
- Update events：`./contracts/events.md`（队列/状态机与通知触发）。
- SQLite schema：`./contracts/db.md`（stacks/services、候选版本、任务与审计）。
- Compose stack definition：`./contracts/file-formats.md`（stack 注册、忽略规则与 compose 路径形状）。
- Docker Compose runner：`./contracts/cli.md`（以 `docker compose` 为主的更新执行与状态探测）。
- 契约索引：`./contracts/README.md`。

## 验收标准

- 已注册 stack 的 service 使用 `repo/app:5.2`；registry 出现 `repo/app:5.3` 且 manifest 含 host arch → UI 显示“可更新”与候选版本 `5.3`（含 digest），并允许执行更新。
- 候选 tag 的 manifest 不含 host arch → UI 显示“arch 不匹配”，默认不允许执行更新（除非用户显式覆盖）。
- 用户配置 service 忽略规则（如 `5.3.*` 或某个 semver 范围）后，满足条件的 tag 不计入“可更新”，但详情中可见“已被忽略”的记录与原因。
- webhook 触发“更新某个 service”且鉴权通过 → 创建一条更新任务，在 UI 中可见，包含触发来源与参数。
- 更新后 healthcheck 在超时前 healthy → 任务 `success`，记录 new digest 与耗时并发送通知。
- 更新后 healthcheck 超时或 unhealthy → 按 old digest 回滚并复测，UI 状态为 `rolled-back` 或等价，并发送失败/回滚通知。
- 启用更新前备份且 stack 配置了备份目标 → 更新前先执行备份，UI 显示备份产物路径与体积（或失败原因）。
- 系统阈值 `100MiB`、目标体积超过阈值 → 该目标被跳过并在任务日志标注 `skipped_by_size`。
- 备份要求 fail-closed 且备份步骤失败（非跳过） → 不继续执行更新，报告失败原因并发送通知。
- 更新成功且相关服务 1 小时内持续 healthy → 达到稳定窗口后自动删除关联备份产物并写入审计。

## 验证

- Unit tests（Rust）：semver/忽略规则匹配与“同级别提示”判定；registry manifest 解析（含 manifest list）与 arch 匹配；更新状态机（happy path / rollback path）。
- Integration tests（Rust，可在 CI 中用最小 Docker 场景模拟）：带 healthcheck 的测试容器验证“更新→等待→回滚”；multi-arch manifest fixture 验证 arch 分支提示；备份（docker volume + bind mount）的备份、体积阈值跳过、fail-closed 行为与清理任务。
- E2E（Web）：MVP 仅覆盖关键页面可渲染与基本交互（不强制引入新测试框架）。
- Quality checks：Rust `cargo fmt`、`cargo clippy -D warnings`、`cargo test`；Web `npm run lint`、`tsc`、`vite build`。

## 参考

- `docs/plan/0001:dockrev-compose-updater/PLAN.md`（pending delete approval）
- `docs/plan/0001:dockrev-compose-updater/contracts/http-apis.md`
- `docs/plan/0001:dockrev-compose-updater/contracts/events.md`
- `docs/plan/0001:dockrev-compose-updater/contracts/db.md`
- `docs/plan/0001:dockrev-compose-updater/contracts/file-formats.md`
- `docs/plan/0001:dockrev-compose-updater/contracts/cli.md`
- `docs/plan/0001:dockrev-compose-updater/ui/daisyui-theme.md`
- `docs/plan/0001:dockrev-compose-updater/ui/preview.html`
- `docs/plan/0001:dockrev-compose-updater/ui/dashboard.svg`
- `docs/plan/0001:dockrev-compose-updater/ui/service-detail.svg`
- `docs/plan/0001:dockrev-compose-updater/ui/system-settings.svg`
- `web/`
- `README.md`
- `docs/plan/README.md`
