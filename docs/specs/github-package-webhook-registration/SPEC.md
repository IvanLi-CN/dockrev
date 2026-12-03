# GitHub Packages Webhook 自动注册

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- Dockrev 以轮询/手动触发为主，无法在 GHCR 发布新镜像版本时“主动唤醒”扫描与通知。
- 目标是在 GitHub Packages（GHCR）发生新版本发布时由 GitHub 主动回调 Dockrev，触发扫描与通知。
- 约束：需要通过 GitHub API 自动注册 webhook；Web UI 可配置目标与凭据；PAT 不得回传给前端，只能掩码展示。

## 目标 / 非目标

### Goals

- 在 Settings 中新增 “GitHub Packages (GHCR) Webhook” 配置区：支持仓库 URL / profile URL / 用户名输入并自动解析 owner/repo；可拉取并勾选 repo 列表（默认全选）；支持 PAT（仅后端使用，GET 永不返回明文）；支持 callback URL（默认按浏览器当前 URL 推算）。
- 支持多个 owner（多个 targets），repo 勾选集合允许跨 owner。
- 后端按用户选择的 repos 自动注册 GitHub webhook（订阅 `package` 事件），并保证幂等：重复保存/同步不创建重复 webhook；已存在目标 webhook 时复用并必要时更新。
- webhook 投递到达后验证签名（`X-Hub-Signature-256`），校验事件为 `package` + `action=published`；对命中 repo 触发一次 discovery scan（Job），并复用现有通知机制。

### Non-goals

- GitHub App / OAuth 登录（本计划只用 PAT）。
- Org-level webhook（`POST /orgs/{org}/hooks`）与 org owner 权限链路（按 repo 级 webhook 为主）。
- 默认自动删除/清理 repo 中旧 webhook（必须用户确认后才执行删除）。
- 为所有 registry（Docker Hub/Quay/Harbor 等）提供统一 webhook 抽象（仅覆盖 GitHub Packages / GHCR）。

## 范围（Scope）

### In scope

- GitHub Packages webhook 集成配置的持久化（DB schema 设计见契约）。
- 后端 API：解析输入并列出 repos；读取/更新配置（PAT 掩码）；同步 webhook（幂等创建/更新/复用）；冲突处理（用户确认后删除旧 webhook）；接收 webhook（签名校验 + 事件过滤 + 触发 job）。
- Web UI（Settings）：配置区、targets 列表、repo 勾选表、PAT 输入掩码、callback URL 默认推算与可编辑。

### Out of scope

- 部署层面的公网可达性、TLS、反向代理配置（由 deployer 负责）。
- 无 token 条件下的“仅 public repo”弱功能（本计划要求配置 PAT 才能完成解析+同步）。
- 后台定期校验/自动修复 repo webhook 配置漂移（仅提供手动“同步 webhook”）。

## 需求（Requirements）

### MUST

- UI 支持输入一个或多个 `targets`（repo URL / profile URL / username），保存前可预览解析结果与 repo 列表（默认全选）。
- PAT 掩码：GET 配置返回 `******` 或空值，不得返回真实 PAT；PUT 允许提交 `******` 表示“不修改既有 PAT”；后端日志/错误不得打印 PAT。
- 未保存 PAT 时，不允许解析 profile/username，也不允许同步 webhook（UI 与后端均需校验与错误提示）。
- callback URL 默认值为 `new URL('/api/webhooks/github-packages', window.location.origin).toString()`，用户可手动覆盖。
- “同步 webhook”幂等：对每个选中 repo，创建前先 `list hooks` 并匹配 `config.url==callbackUrl` 且订阅包含 `package` 的 webhook；已存在则复用（noop 或仅必要更新），不存在则创建。
- 重复 webhook 冲突处理：`list hooks` 匹配到多个时返回 `conflict` 并提供候选 hook 列表（id + url + events + active + updated_at 摘要）；UI 必须询问是否删除旧的；用户确认后再次 sync 携带明确删除指令（目标 repo + `keep_hook_id` + `delete_hook_ids`），最终仅保留 1 个目标 webhook。
- webhook 接收端必须验证 `X-Hub-Signature-256`，签名失败返回 401。
- webhook 接收端必须过滤事件：只处理 `X-GitHub-Event=package` 且 payload 中 `action=published`。
- webhook 投递按“至少一次”语义处理：必须使用 `X-GitHub-Delivery` 去重（TTL/窗口由实现定义），避免重复触发扫描。
- webhook 命中后触发一次 `discovery` job（`scope=all`），并将触发来源写入审计字段（`created_by` / `reason`）。
- repo 列表合并规则：多个 targets 解析出重复 repo（同 `owner/repo`）时去重；若任一来源为选中则视为选中。

## 行为规格

### API 与事件接口

- Settings 配置 API：解析 targets 并列出 repos；读取/更新配置（PAT 掩码）；同步 webhook（含冲突候选与删除指令）。
- 接收端路径固定为 `/api/webhooks/github-packages`。
- GitHub 事件：`package`，触发条件为 `action=published`。

### 持久化契约

- 保存 PAT（掩码读取）、webhook `hook_id` 与 delivery 去重记录；webhook secret 由服务端生成并持久化，UI 不展示明文。
- 幂等判定同时使用 GitHub 现有 hooks 列表与本地持久化 `hook_id`。

## 验收标准

- Given 管理员打开 Settings 且未配置集成，Then 展示 target 输入框、空 PAT、按当前 origin 推算的 callback URL，repo 列表为空并提示“先解析”。
- Given 输入 repo URL 并解析，Then repo 列表仅包含该 repo 且默认勾选。
- Given 输入 profile URL 或 username 并解析，Then 展示该 owner 下的 repos 且默认全选。
- Given 先后加入两个不同 owner 的 targets，Then repo 列表可跨 owner 勾选（默认全选），保存后完整回显。
- Given 已保存 PAT，When 再次打开 Settings，Then PAT 显示为掩码，任何 GET 响应不包含明文。
- Given 已完成一次“同步 webhook”，When 再次同步，Then 每个选中 repo 结果为 `noop`（或仅必要 update），GitHub 上不出现重复 webhook。
- Given 某 repo 已存在多个与 callback URL 相同且订阅 `package` 的 webhook，When 同步，Then UI 展示冲突详情并询问是否删除旧的。
- Given 用户确认删除旧的并再次同步（携带 keep/delete 指令），Then 删除重复项，仅保留 1 个目标 webhook，后续同步保持幂等。
- Given 收到 `package` webhook 且签名无效，Then 返回 401 且不触发任何 job。
- Given 收到签名有效、`action=published` 且 repo 在选中集合中的 webhook，Then 创建 `discovery` job（`scope=all`）并记录触发来源为 GitHub webhook。
- Given GitHub 重复投递同一 `X-GitHub-Delivery`，Then 仅触发一次 discovery job，其余请求 2xx 返回但不重复触发。

## 验证

- Unit tests（Rust）：target 输入解析（repo/profile/username 及常见变体）；webhook 幂等匹配（`config.url` + `events` 组合）；`X-Hub-Signature-256` 校验与 delivery 去重。
- Integration tests（Rust API）：settings GET/PUT 掩码策略（`******` merge_secret 语义）；sync 在“已存在 hook / 不存在 hook / 多个 hook”下的行为（GitHub client 可 mock）；webhook receiver 签名失败/成功与 job 创建断言。
- Storybook：在 Settings 相关 mocks 中补齐 GitHub webhook 配置数据形状。
- 质量门槛：通过既有 Rust tests + TypeScript typecheck，不引入新工具链。

## 参考

- `docs/plan/hkr8b:github-package-webhook-registration/contracts/http-apis.md`
- `docs/plan/hkr8b:github-package-webhook-registration/contracts/events.md`
- `docs/plan/hkr8b:github-package-webhook-registration/contracts/db.md`
- `README.md`
- `docs/plan/hkr8b:github-package-webhook-registration/PLAN.md`（pending delete approval）
