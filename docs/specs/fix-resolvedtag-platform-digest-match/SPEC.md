# Dockrev API：resolvedTag 推测兼容 runtime platform digest

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 现象：线上仍出现 `? → <candidate>`，无法推测当前版本号（`resolvedTag`）。
- 影响：浮动 tag（`latest` / `major.minor` / `*-alpine` 等）无法展示 `tag ≈ <semver>`，并可能误判“有更新”。
- 根因（推测，实现中以测试验证）：registry `GET /manifests/<tag>` 的 `Docker-Content-Digest` 在 multi-arch 场景通常是 index/manifest-list digest，而 Docker runtime 从 `.RepoDigests` 采集的 digest 在不同环境中可能是 index digest 或平台子 manifest digest；单一 digest 等值比较在其中一种口径下必然失败。

## 目标 / 非目标

### Goals

- `resolvedTag` 推测在两种 runtime digest 口径下都可用：runtime digest == index digest；runtime digest == host platform 对应的平台子 manifest digest。
- “no update fast-path”在 runtime digest 已知时，不因 digest 口径差异误报更新。

### Non-goals

- 不改变“runtime digest 不唯一（多 digest）则降级不推测”的策略。
- 不改变 candidates 选择策略（只修复 digest 对齐与比较）。

## 需求（Requirements）

### MUST

- registry manifest 元数据必须同时暴露 index digest 与平台 digest，供匹配使用。
- `digest(tag) == runtime_digest` 的判定必须在 index 或平台 digest 任一相等时成立。
- runtime digest 已知且候选 tag 的 digest 与当前运行 digest 等价时，必须清除候选（视为无更新）。

### SHOULD

- 降级路径保持既有语义：runtime digest 缺失或多 digest 时不产出 `resolvedTag`。

## 行为规格

- 匹配规则：`runtime_digest ∈ {index_digest, platform_digest(tag)}` 视为同一镜像版本。
- no-update fast-path 复用同一等价判定，避免口径差异导致的误报。

## 验收标准

- Given multi-arch 镜像 + 浮动 tag（如 `latest`）且 runtime digest 为 platform digest，When 执行一次 check，Then API 返回非空 `services[].image.resolvedTag`，UI 不再显示 `?`。
- Given runtime digest 已知且候选 tag 的 digest 与当前运行 digest 等价（index/platform 任一匹配），When 执行一次 check，Then 该服务不保留候选版本（视为无更新）。

## 验证

- `cargo test -p dockrev-api`
- 单测覆盖：registry manifest 同时暴露 index digest 与 platform digest；resolvedTag 可用 platform digest 命中；no-update fast-path 可用 platform digest 清除候选。

## 参考

- `crates/dockrev-api/src/registry.rs`（index/platform digest 解析）
- `crates/dockrev-api/src/api/mod.rs`、`crates/dockrev-api/src/api/stacks.rs`（resolvedTag 推断与 no-update fast-path）
- `docs/plan/n2z72:fix-resolvedtag-platform-digest-match/PLAN.md`（pending delete approval）
