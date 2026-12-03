# Dockrev：仅同 tag 的新 digest 更新（digest-only candidate）

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- Dockrev 曾在扫描时基于 registry tags 选择“更高版本”的候选 tag（candidate），导致带前缀数字的 tag（如 `8-alpine`）可能被错误升级到更高主版本（如 `9.0.2`），出现“跨标签版本”提示。
- 更新确认弹窗存在“目标版本选择”能力，且其数据源与列表不一致，带来误更新风险。
- 本规范冻结更明确的产品口径：**Dockrev 仅支持“同 tag 的 digest 更新”，不支持跨 tag 变更**。

## 目标 / 非目标

### Goals

- 扫描结果定义：candidate 仅表示“当前配置 tag（raw tag）对应的最新 registry digest”与“当前 runtime digest”不同，即同 tag 的新 digest。
- UI：移除版本选择控件；确认弹窗数据与列表完全一致（只展示并使用 `svc.candidate`）。
- 一致性：执行更新必须锁定扫描时确定的 digest，不一致返回 409 Conflict，要求重新扫描/刷新。
- 删除候选接口 `GET /api/services/:id/candidates`，前端不再调用。
- 除本地测试外，必须在 `codex-testbox` 上用 Docker/Compose 做集成验证（按 shared host 规则隔离与清理）。

### Non-goals

- 不支持跨 tag 更新（例如 `8-alpine -> 9.0.2` 或 `15-alpine -> 15.6-alpine`）。
- 不对 registry 查不到的当前 tag manifest 做兜底/猜测；查不到则不产生 candidate。
- 不新增/改动 UI 结构与交互（除去掉版本选择控件与跨标签展示）。

## 范围（Scope）

### In scope

- 后端扫描改为同 tag digest-only candidate；更新接口加 digest 锁定与 409；移除 `/candidates` endpoint；补齐/更新单测。
- 前端移除 `UpdateTargetSelect` 与 `/candidates` 调用；去掉跨标签展示；更新请求必带 digest；冲突错误提示。
- `codex-testbox` 上按隔离规则完成 Docker/Compose 集成验证并记录 Test Plan。

### Out of scope

- 跨 tag / 跨 semver 的升级发现与执行。

## 需求（Requirements）

### MUST

- candidate 的 tag 必须等于服务当前 `image.tag`（raw tag）；不允许出现跨 tag candidate。
- 更新目标必须以 `repo@sha256:<digest>` pin 执行，digest 来自最近一次扫描持久化的 `svc.candidate.digest`。
- `POST /api/updates`（`scope=service`）：
  - `targetTag` 若提供必须等于该服务 `image.tag`，否则 400。
  - `targetDigest` 前端必须提供；服务端必须校验其与 DB 中 `svc.candidate.digest` 一致，否则 409（details：`serviceId/expectedDigest/gotDigest`）。
- `GET /api/services/{service_id}/candidates` 必须不存在；Web 不再发起该请求。
- runtime digest 缺失时不得产生 candidate（宁可不报，也不误报）。

### SHOULD

- Web 删除 candidates 相关类型与请求封装（`ServiceCandidateOption`、`listServiceCandidates` 等）。
- 冲突错误提示必须引导用户刷新/重扫。

## 行为规格

- “新版本”定义：同一 raw tag 下，registry 返回的 digest 与当前运行态 digest 不一致（digest-only）。
- 更新目标：`repo@sha256:<digest>` pin；即使同主版本也不允许指定不同 tag。
- 冲突返回：409，带 `serviceId/expectedDigest/gotDigest` 明细。

## 验收标准

- Given 服务配置 `valkey/valkey:8-alpine` 且 registry 存在更高 semver tags（如 `9.0.2`），When 扫描完成，Then `svc.candidate` 要么不存在（无更新），要么 `svc.candidate.tag == "8-alpine"`（绝不跨 tag）。
- Given 列表显示 candidate digest 为 `D_scan`，When 用户确认更新并发出请求，Then 请求携带 `targetDigest == D_scan`；服务端若当前 candidate digest != `D_scan` 则返回 409 并提示刷新/重扫。
- When 执行更新，Then 实际更新使用 `repo@sha256:<digest>` pin，与扫描 digest 一致。
- `GET /api/services/:id/candidates` 返回 404，前端不再发起该请求。
- 在 `codex-testbox` 的 Docker/Compose 集成验证通过，并留下可复现命令序列（写入 PR Test Plan）。

## 验证

- 本地：`cargo test -p dockrev-api`；`cd web && bun run build`（至少 typecheck + build）。
- `codex-testbox` 集成验证（必须）：按 `shared-testbox-runner` 的 RUN_ID/COMPOSE_PROJECT 规范执行，验证 discovery/scan 注册 fixture compose、fixture 服务为 `valkey/valkey:8-alpine` 且扫描后不产生跨 tag candidate、错误 `targetDigest` 返回 409、正确 digest 返回 200 jobId；清理仅删除本次 run 的 compose 项目资源与 run 目录，禁止全局 prune。

## 参考

- `crates/dockrev-api/src/api/mod.rs`（`/candidates` 路由已移除）
- `crates/dockrev-api/src/api/operations/transitions/request.rs`（`targetTag`/`targetDigest` 校验）
- `docs/plan/vah6t:same-tag-digest-only-updates/PLAN.md`（pending delete approval）
