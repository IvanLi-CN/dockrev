# Dockrev API：修复 multi-arch 镜像 resolvedTag 推测与 digest 对齐

> 本主题合同已被 `Successor` 指定的后继文档取代；本文保留历史契约，实现事实见 `./IMPLEMENTATION.md`，演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 现象：Web UI 中大量服务在 Versions 列显示 `? → <candidate>`，无法推测当前版本号（`resolvedTag`）。
- 预期：Compose 使用 `latest` / `18-alpine` / `4.39` 等非严格 semver tag 时，Dockrev 能基于运行态 digest 反推可解释的版本 tag，用于展示与状态判断。
- 根因：Docker 运行态采集到的 `RepoDigests` 通常是 multi-arch index / manifest-list digest，而 registry manifest 解析在 multi-arch 场景优先返回 host platform 子 manifest digest；两类 digest 口径不一致，导致 `digest(tag) == runtime_digest` 永远不成立，`resolvedTag`/`resolvedTags` 恒为空。

## 目标 / 非目标

### Goals

- 统一 digest 口径：优先使用 registry 返回的 `Docker-Content-Digest`（tag 对应的 manifest/index digest），与 Docker 运行态 `RepoDigests` 对齐。
- digest 对齐后，multi-arch 镜像上的 `resolvedTag` 推测可正常工作（存在同 digest 的可解析版本 tag 时）。

### Non-goals

- 不改变 candidates 选择策略（例如 `latest` 的 semver 候选排序）；仅修复当前版本推测与 digest 对齐。

## 需求（Requirements）

### MUST

- registry manifest 解析在 multi-arch manifest-list 下必须优先返回响应头 `Docker-Content-Digest`，而不是子 manifest digest。
- digest 对齐后，`GET /api/stacks/:id` 的 `services[].image.resolvedTag` 在可匹配场景下必须非空。

## 行为规格

- digest 展示值（candidate/current）由“子 manifest digest”改为 index digest；index digest 可用于 `repo@sha256:<digest>` 拉取且跨平台一致。
- 匹配条件仍为单一等值比较：`digest(tag) == runtime_digest`。

## 验收标准

- Given 一个 multi-arch 镜像服务使用 `latest`（或 `major.minor` / `*-alpine` 等非严格 semver tag），且 registry 中存在某个可解析版本 tag 与其指向同一 digest，When 执行一次 check，Then `/api/stacks/:id` 返回非空 `services[].image.resolvedTag`，Web UI 不再显示 `?`。

## 验证

- `cargo test -p dockrev-api`
- 单测覆盖：registry manifest 解析在 multi-arch manifest-list 下应优先返回 header digest（而非子 manifest digest）。

## 参考

- `crates/dockrev-api/src/registry.rs`（manifest 解析与 digest 选择）
- `crates/dockrev-api/src/api/mod.rs`（check 与 resolvedTag 推断）
- `docs/plan/2dkvs:fix-resolvedtag-multiarch-digest/PLAN.md`（pending delete approval）
