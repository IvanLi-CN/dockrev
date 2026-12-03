# Dockrev Web：版本气泡 debug 信息补齐

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 版本气泡（Current / Candidate）已能展示 digest tags，但仍有两个可追溯性/可读性痛点：
  - ServiceDetail 页 banner 的 `当前 → 候选` 仍是纯文本，无法分别打开两个气泡，排查「当前版本为什么无法推测」不顺手。
  - digest tags 聚合依赖逐个 tag 拉 manifest，部分请求 timeout / error 时服务端静默跳过，UI 无法判断列表是否完整。
- 另有「占位/提示」信息（例如显示 `?`、`标签=?`）对用户没有价值，污染视觉与理解。

## 目标 / 非目标

### Goals

- ServiceDetail banner：当前版本与候选版本的 tag 都是独立 popover trigger，各自展示自己的气泡；移除 `标签=?` 之类无价值文案。
- `CurrentVersionPopover` / `VersionTagsPopover`：trigger 默认显示有意义的信息（优先 `resolvedTag`，其次 raw tag；不展示 `?`）。
- digest tags 列表展示扫描摘要（repo tags 总数、manifest ok / timeout / error），可能不完整时明确提示原因。

### Non-goals

- 不修改后端 `resolvedTag` / `resolvedTags` 的推测逻辑与候选选择策略。
- 不改变 updateStatus 的判定口径（updatable / hint / crossTag 等）。

## 范围（Scope）

### In scope

- `ServiceDetailPage` banner 的版本展示改为可交互 current / candidate popovers。
- 两个版本气泡的 trigger 展示口径与扫描摘要呈现。
- Storybook 用例与手工验收。

### Out of scope

- 后端推测逻辑、候选选择与 updateStatus 判定。
- 其他页面的 banner 文案。

## 需求（Requirements）

### MUST

- ServiceDetail banner 的当前 tag 与候选 tag 分别作为触发器打开 `CurrentVersionPopover` / `VersionTagsPopover`。
- 版本 trigger 不显示 `?` 占位；优先展示 `resolvedTag`，其次 raw tag。
- digest tags 气泡展示扫描摘要，并在可能不完整时说明原因；仍可复制全部与匹配列表。

### SHOULD

- 扫描摘要区分 repo tags 总数与 manifest 查询的 ok / timeout / error 数量，便于判断缺口来源。

## 行为规格

- banner 触发划分：`当前 → 候选` 中左侧为当前版本触发器、右侧为候选版本触发器，两者独立开合。
- trigger 文案：`resolvedTag` 存在时用 `resolvedTag`；否则用 raw tag；两者都不可用时才降级，不输出 `标签=?`。
- 扫描摘要：气泡内展示 repo tags 总数与 manifest 查询统计（ok / timeout / error）；当存在 timeout / error 时提示「列表可能不完整」及原因。
- 复制能力：保留「复制全部」与「复制匹配」。
- 交互基座沿用 `docs/specs/split-version-popovers/SPEC.md` 的拆分契约（hover / 固定 / 关闭不重述）。

## 验收标准

- Given ServiceDetail 页 banner 的 `当前 → 候选`，When hover / click 当前 tag 或候选 tag，Then 分别出现对应 popover（当前版本为 `CurrentVersionPopover`，候选为 `VersionTagsPopover`）。
- Given `resolvedTag` 缺失且 raw tag 非 semver，When 展示版本 trigger，Then 不出现 `?` 这类占位符；仍可通过 popover 查看「无法推测」的关键原因。
- Given digest-tags 接口在部分 manifest lookup timeout / error，When 打开 popover，Then UI 明确显示扫描摘要并提示「列表可能不完整」的原因；且仍可复制全部/匹配列表。

## 验证

- `cargo test -p dockrev-api` 通过。
- `cd web && bun run lint` 通过。
- 手动验收：Storybook 中相关 stories 交互符合预期。

## 参考

- `docs/specs/split-version-popovers/SPEC.md`（当前/候选气泡拆分契约）
- `web/src/pages/ServiceDetailPage.tsx`
- `web/src/components/CurrentVersionPopover.tsx`
- `web/src/components/VersionTagsPopover.tsx`
- `web/src/api.ts`
- `web/src/stories/components/CurrentVersionPopover.stories.tsx`
- `web/src/stories/components/VersionTagsPopover.stories.tsx`
- `docs/plan/dxdvu:version-popover-debug-bubbles/PLAN.md`（pending delete approval）
