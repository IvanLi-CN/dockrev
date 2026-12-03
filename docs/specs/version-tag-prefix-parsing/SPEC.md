# Dockrev API：解析带后缀的数字 tag（15-alpine 等）

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 线上存在大量“数字版本 + 后缀”的 tag（例如 `15-alpine`、`7-alpine`、`15.6-alpine`、`5.1.4_v2.0.11`）。
- 后端 `parse_version()` 仅支持纯 semver（或 `major` / `major.minor` 的 coercion），上述 tag 无法解析为版本号。
- `current_tag` 无法解析时，候选选择逻辑会回退到“字典序最大值”，出现明显不合理的候选（例如 `trixie` / `windowsservercore` 被选为版本候选），并在 UI 被标记为“标签关系不确定”。

## 目标 / 非目标

### Goals

- `parse_version()` 支持“前缀数字版本”：在 `v` 前缀后读取 `major(.minor)?(.patch)?` 的数字前缀，忽略其后缀（如 `-alpine`、`_v2...`）。
- 仍保持严格 semver（含 prerelease/build）的优先解析。
- 回归测试覆盖 `15-alpine` / `7-alpine` 等场景，避免再次退化。

### Non-goals

- 不在本规范内处理 `/api/services/:id/candidates` 的请求稳定性（另立计划）。
- 不改 Web 的状态判定逻辑与交互（仅依赖更正确的候选输出改善展示）。
- 不尝试“完全理解”复杂 tag（例如 `5.1.4_v2.0.11` 的双版本语义），仅解析其前缀数字版本。

## 范围（Scope）

### In scope

- 扩展 `crates/dockrev-api/src/ignore.rs` 中 `parse_version()` 的解析能力（前缀数字版本）。
- 单测覆盖前缀数字版本与非数字 tag 混合的排序场景。
- `cargo test -p dockrev-api`。

### Out of scope

- UI / Storybook 变更与视觉调整。

## 需求（Requirements）

### MUST

- `parse_version()` 必须在严格 semver 解析失败后，提取数字前缀（数字与点）并 coercion 为 semver；前缀为空则返回 `None`。
- `major` / `major.minor` 形式的 coercion 必须继续支持。
- 非数字 tag（如 `sha-...`、`trixie`、`windowsservercore`）必须解析为 `None`，不得参与版本比较。

## 行为规格

- 解析顺序：trim → 去可选 `v` 前缀 → 严格 semver → 数字前缀 → `major` / `major.minor` coercion。
- `15-alpine` → `15.0.0`；`15.6-alpine` → `15.6.0`；`5.1.4_v2.0.11` → `5.1.4`；`sha-5177f0e` → `None`。

## 验收标准

- Given `current_tag=15-alpine` 且 tags 含 `15.6-alpine` 与 `trixie`，When 计算候选，Then 候选为 `15.6-alpine`（或更高数字 tag），不会选择 `trixie`。
- Given `current_tag=7-alpine` 且 tags 含 `7.1-alpine` 与 `windowsservercore`，When 计算候选，Then 候选为 `7.1-alpine`（或更高数字 tag），不会选择 `windowsservercore`。

## 验证

- `cargo test -p dockrev-api`，含 `parse_version_prefix_numeric` 等回归用例。

## 参考

- `crates/dockrev-api/src/ignore.rs`（`parse_version()` 与其单测）
- `docs/plan/qsfyj:version-tag-prefix-parsing/PLAN.md`（pending delete approval）
