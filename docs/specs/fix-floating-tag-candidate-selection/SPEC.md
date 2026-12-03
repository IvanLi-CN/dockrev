# Dockrev API：floating tag 候选选择避免版本倒挂（latest → semver）

> 本主题合同已被 `Successor` 指定的后继文档取代；本文保留历史契约，实现事实见 `./IMPLEMENTATION.md`，演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 线上出现版本倒挂：某些服务使用 floating tag（如 `latest`），候选 tag 却被选成更低版本（例如 `v0.2.11 → v0.2.9`）。
- 根因：后端 candidates 选择在 `current_tag` 无法解析为版本号时回退“字典序最大值”，而字典序把 `v0.2.9` 视为大于 `v0.2.11`。

## 目标 / 非目标

### Goals

- 当 `current_tag` 无法解析为版本号（如 `latest` / `sha-xxxx`）且 tags 中存在可解析版本 tag（semver 或数字前缀版本）时，候选 tag 必须选“版本最大者”。
- 仅在 tags 中不存在任何可解析版本 tag 时，才允许使用“字典序最大值”兜底。
- 补单测回归，避免再次出现版本倒挂。

### Non-goals

- 不改动 Web UI 展示与交互。
- 不改动 resolvedTag 推测逻辑。
- 不改动 HTTP API schema。

## 需求（Requirements）

### MUST

- `select_candidate_tag()` 在 `current_tag` 不可解析时，必须优先按版本排序取最大值，而不是按字典序。
- 无任何可解析版本 tag 时，必须保持既有字典序兜底行为。

## 行为规格

- 候选选择顺序：版本可比较时按 semver/数字前缀版本排序；否则字典序。
- `current_tag=latest`、tags 含 `v0.2.9` 与 `v0.2.11` → 候选 `v0.2.11`。

## 验收标准

- Given `current_tag=latest` 且 tags 含 `v0.2.9` 与 `v0.2.11`，When 计算候选 tag，Then 候选为 `v0.2.11`。
- Given tags 中不存在任何可解析版本 tag（仅 `alpha` / `beta`），When 计算候选 tag，Then 行为保持现状（字典序兜底）。

## 验证

- `cargo test -p dockrev-api`。

## 参考

- `crates/dockrev-api/src/candidates.rs`（`select_candidate_tag()`，后已移除）
- `docs/plan/6kvn2:fix-floating-tag-candidate-selection/PLAN.md`（pending delete approval）
