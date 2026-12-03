# Dockrev：digest-tags snapshot 持久化（不再 live scan）

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 当前版本气泡（CurrentVersionPopover）与候选版本气泡（VersionTagsPopover）打开时会调用 `/api/services/:id/digest-tags` 做 live 扫描：后端需 fan-out 拉 registry manifests，出现“加载中…”，且数据不是“上次扫描的结果”，与 check/runtime-scan 的推测链路存在时间漂移，参考价值下降。
- 需求：同 digest 的 tags 必须在扫描时获取并落库，UI 只读快照，避免 UI 行为影响数据口径。

## 目标 / 非目标

### Goals

- Popover 不再触发 live registry 扫描，只展示“最后一次扫描快照”。
- 快照存储：独立表、单行 compact JSON string、每 digest 一行，且每 service 仅保留 current/candidate 相关 digest 行。
- 深度限制：稳定顺序选取最近 X 个 tags（默认 X=100）做 digest 比对，并在 UI 展示 `repoTagsConsidered/repoTagsTotal` 与 manifest 扫描摘要。

### Non-goals

- 不做“按 tag 实际更新时间排序”的最近 X 个（标准 Registry v2 `tags/list` 不提供该元数据）。
- 不移除现有 `/api/services/:id/digest-tags`（保留为调试/可观测性用途），但 Web UI 不再依赖它。

## 范围（Scope）

### In scope

- 扫描时生成并 upsert digest-tags 快照；按 service prune 仅保留 current/candidate digest。
- 新增 snapshot API；Web popovers 改为只读快照并展示 `checkedAt` 与 considered/scan 摘要。
- API tests 与 web mocks 补齐。

### Out of scope

- 快照内容的实时刷新（刷新入口仍依赖 check/runtime-scan）。

## 需求（Requirements）

### MUST

- 打开 CurrentVersionPopover / VersionTagsPopover 时不得触发 live registry 扫描（不调用 `/api/services/:id/digest-tags`），只读 snapshot endpoint。
- 快照缺失（未执行过 check/runtime-scan 或被 prune）时必须明确提示“快照缺失：请先执行一次 check”，不得出现长时间“加载中…”。
- 展示 tags 与 `checkedAt`；在深度限制/timeout/error 时展示清晰 scan summary。

### SHOULD

- 通过深度限制（X=100）+ 并发与预算控制约束扫描耗时。

## 行为规格

- 快照粒度：`(image repo, digest)`，单行 compact JSON，随扫描 upsert 并 prune。
- UI 字段：`checkedAt`、`repoTagsConsidered`、`repoTagsTotal`、manifest 扫描摘要（timeout/error 计数）。

## 验收标准

- Given 打开 CurrentVersionPopover / VersionTagsPopover 并渲染“同 digest 的 tags”，Then 不触发 live registry 扫描，只读取 snapshot endpoint。
- Given 最近一次 check/runtime-scan 已执行，When 打开 popover，Then 展示 tags + `checkedAt`，深度限制/timeout/error 时展示 scan summary。
- Given 未执行过 check/runtime-scan 或快照被 prune，When 打开 popover，Then 明确提示“快照缺失：请先执行一次 check”。

## 验证

- `cargo test -p dockrev-api`
- `cd web && bun run lint`
- `cd web && bun run build`

## 参考

- `docs/plan/fknrb:digest-tags-snapshot/PLAN.md`（pending delete approval）
