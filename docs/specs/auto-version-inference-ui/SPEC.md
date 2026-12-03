# Dockrev：自动推测当前版本号（floating tag 反推 + UI 交互对齐）

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- Compose 使用 `latest` 等 floating tag 时，Dockrev UI 无法判断“当前运行版本”与 semver tag 的关系，列表状态经常退化为“需确认 / tag 关系不确定”。
- 用户只能手工对照 registry 与日志中的 tag→digest，才能确认是否跨版本更新或是否真的有更新，成本高且容易误判。
- 本规范在不改变部署方式（仍可用 tag）的前提下，基于运行中容器的 digest 与 registry 信息反推可解释的“当前版本号”（semver tag），用于 UI 展示与状态判断。

## 目标 / 非目标

### Goals

- 对 floating tag（如 `latest`）自动推测 `resolvedTag`（semver），用于 UI 展示：`latest ≈ v0.2.9`。
- 推测结果用于同序列/跨 tag 判断，使状态更符合直觉，减少“需确认”。
- 以 digest 为准消除误报：候选版本 digest 与当前运行 digest 相同时视为“无更新”。
- 推测机制可解释、可降级：推测失败时不改变原有功能，不误导。

### Non-goals

- 不把系统全面切换为 `repo@sha256:...` 的不可变部署（另立计划）。
- 不对非 semver tag（如 `stable`、`prod`）做智能推断，除非它本身是 semver 或后续明确加入规则。
- 不承诺在“多容器 / 多 digest 并存”情况下给出唯一推断结果，默认降级。

## 范围（Scope）

### In scope

- 后端 check 流程在可获取运行中容器信息时采集服务的 runtime digest（与该 image repo 对应的 `RepoDigests`）。
- 基于 runtime digest 与 registry manifest（按 host platform 解析）推断 `resolvedTag`（semver），并持久化、通过 stack/service API 下发。
- Registry multi-arch index 解析：对 manifest list / OCI index 选择 host platform 对应的 digest，用于与 runtime digest 对齐比较。
- Web 在 Overview / Services / ServiceDetail 展示 `tag ≈ resolvedTag`；存在 `resolvedTag` 时以其为基准判断同序列/跨序列。

### Out of scope

- 增加或修改鉴权模型与权限范围。
- 改动 Compose discovery 逻辑。

## 需求（Requirements）

### MUST

- 同时满足以下条件时必须输出 `resolvedTag`：
  - `image.tag` 不是 semver（例如 `latest`）；
  - 能唯一确定 runtime digest（单个 digest）；
  - registry 中存在至少一个 semver tag，其 manifest digest（host platform）与 runtime digest 相同。
- `resolvedTag` 的选择规则必须稳定且可解释：在所有 digest 等于 runtime digest 的 semver tag 中选“最高 semver”（稳定版优先于 pre-release，兼容 `v0.2.9` / `0.2.9`）；若候选版本本身为 semver 且 digest 相同，优先选它。
- HTTP API 返回的 `resolvedTag` / `resolvedTags` 必须是可选字段，向后兼容旧前端与外部使用方。
- UI 在列表与详情页使用 `resolvedTag` 做展示和同序列/跨序列判断；缺失时回退到 `image.tag`。
- 若 `candidateDigest == currentDigest`，该服务在本次 check 结果中必须视为无更新，不再显示候选版本。

### SHOULD

- 当多个 semver tag 指向同一 digest 时，额外返回 `resolvedTags`（按 semver 从高到低），用于 tooltip 与解释。
- 运行环境无法访问 Docker（未挂载 docker.sock 或经 socket-proxy）时，降级为不推测 `resolvedTag(s)`，且不误导。

## 行为规格

- `services[].image` 新增可选字段 `resolvedTag`（string）与 `resolvedTags`（string[]）。
- `services[].image.digest` 的被解释口径冻结为“运行中容器 digest”，仅在可唯一确定单一 digest 时返回；否则返回空并停止推测。
- 运行态出现多 digest（如滚动更新中）时不输出推断结果。

## 验收标准

- Given 服务使用 `image.tag=latest` 且可确定 runtime digest，When 运行一次 check，Then API 返回 `image.resolvedTag=<某个 semver tag>`，Web 列表显示 `latest ≈ <resolvedTag>`。
- Given `image.tag=latest` 且推测得到 `resolvedTag=0.2.9`、候选为 `0.3.0`，When 判断同序列/跨 tag，Then 以 `0.2.9` 为 current，UI 不再显示“tag 关系不确定”。
- Given registry 候选 tag 的 digest 与当前运行 digest 相同，When 运行一次 check，Then 服务不显示候选版本（视为无更新）。
- Given 运行态无法唯一确定 digest（多容器且多个 digest），When 运行一次 check，Then `resolvedTag` 不返回（或为 null），UI 回退到既有行为。

## 验证

- 后端单测：multi-arch index 下的 host platform digest 选择；runtime digest→semver tag 推断，含降级分支（无 digest、多 digest、无匹配 tag）。
- 回归：`cargo test -p dockrev-api`；Web 类型检查与构建必须通过。

## 参考

- `crates/dockrev-api/src/api/mod.rs`（check 主流程与 digest/registry 比对）
- `crates/dockrev-api/src/registry.rs`（manifest/index digest 解析与缓存）
- `crates/dockrev-api/src/db/`（services 持久化字段，原 `db.rs`）
- `web/src/api.ts`
- `web/src/updateStatus.ts`
- `web/src/pages/`（Overview / Services / ServiceDetail 展示与状态判断）
- `docs/plan/zdg25:auto-version-inference-ui/PLAN.md`（pending delete approval）
