# Dockrev：候选版本号推断（candidate resolved tag）

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 服务列表的候选版本主展示位直接使用 `candidate.tag`。当候选 tag 是 `latest` 这类 floating tag 时，即使同 digest 已存在更准确的 semver tag（例如 `v0.2.15`），UI 仍显示 `latest`，版本识别不准确。

## 目标 / 非目标

### Goals

- 在不改变“同 tag + digest-only 更新”语义的前提下，让候选版本主展示位优先显示可推断的 semver 版本。

### Non-goals

- 不改变候选生成规则（仍是同 tag digest-only）。
- 不改变更新执行与 digest 锁定逻辑。
- 不改动 discovery / supervisor / release 流程。

## 范围（Scope）

### In scope

- 后端在 check 阶段推断并持久化 `candidate.resolvedTag`。
- API 下发 `candidate.resolvedTag`（可选字段，向后兼容）。
- 前端候选版本显示优先使用 `candidate.resolvedTag`。
- 补充后端回归测试与前端场景验证。

### Out of scope

- 候选 tag 选择策略本身（例如跨 tag 候选）与更新锁定语义。

## 需求（Requirements）

### MUST

- 候选 digest 对应 tags 中存在可用 semver tag 时，`candidate.resolvedTag` 必须推断并持久化，API 必须下发。
- 候选 digest 无可用 semver tag 时，前端必须回退显示原始 `candidate.tag`，不得显示空值。
- 运行态回写走降级路径（推断失败）时，必须清空 `candidate.resolvedTag`，避免陈旧展示。
- 更新请求必须保持既有行为：仍使用 candidate digest 锁定，不支持跨 tag 更新。

## 验收标准

- Given 服务候选 `candidate.tag=latest` 且 candidate digest 对应 tags 含 `v0.2.15`，When check 完成并刷新列表，Then 主展示候选版本为 `v0.2.15`。
- Given candidate digest 无可用 semver tag，When 列表展示，Then 候选版本回退显示原始 `candidate.tag`，不显示空值。
- Given 运行态回写走降级路径（推断失败），When 完成 runtime scan，Then `candidate.resolvedTag` 被清空。
- 更新请求行为不变：仍使用 candidate digest 锁定，不支持跨 tag 更新。

## 验证

- Rust：`api/tests.rs` 覆盖 candidate resolved tag 推断与降级清理。
- Web：更新 Storybook mock 场景，验证列表与确认弹窗候选展示值。
- 最小验证命令：
  - `cargo test -p dockrev-api resolved_tag_inference`
  - `cargo test -p dockrev-api candidate`
  - `bun --cwd web build`

## 参考

- `crates/dockrev-api/src/api/tests.rs`（回归测试入口）
- `docs/plan/rc9kk:fix-candidate-version-inference/PLAN.md`（pending delete approval）
