# Dockrev Web：版本气泡列表默认折叠

> 当前有效规范以本文为准；实现覆盖与当前状态见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 版本气泡（Current / Candidate）为可追溯性展示 tags 列表，但 tags 很多时默认 dump 大段文本，体验差且干扰阅读。
- 当前版本的 display 口径若直接使用 `resolvedTag`，会把 `latest` 这类非 semver tag 显示成「当前版本」，造成误导。

## 目标 / 非目标

### Goals

- `CurrentVersionPopover` / `VersionTagsPopover`：tags 列表默认不展开，改为通过「显示列表 / 隐藏列表」按需展开。
- 保留统计信息、扫描摘要提示与复制（全部 / 匹配）能力，排查与可追溯性不丢。
- 版本列 display 口径：仅当 `resolvedTag` 为严格 semver 时才用于 display；否则回退到 raw tag（严格 semver）或 `-`；`latest` 等非 semver tag 不出现在当前版本 display 中（仍可在 raw tag 明细气泡查看）。

### Non-goals

- 不修改后端 `resolvedTag` / `resolvedTags` 的推测逻辑与 candidates 选择策略。
- 不改变 tags 扫描 / 聚合接口的返回结构。

## 范围（Scope）

### In scope

- 两个版本气泡的 digest tags / repo tags 区域默认折叠与展开交互。
- 版本列 display 的严格 semver 判定。
- Storybook 用例与手工验收。

### Out of scope

- 后端推测、候选选择与接口结构。
- 气泡之外的版本展示位置。

## 需求（Requirements）

### MUST

- 气泡默认不渲染长列表（无默认大段 `<pre>`），只展示统计与操作按钮。
- 提供「显示列表 / 隐藏列表」切换；展开后可看到完整 tags 列表、可过滤、可复制全部 / 匹配内容。
- 当前版本 display 仅在 `resolvedTag` 为严格 semver 时使用它，否则回退 raw tag（严格 semver）或 `-`。

### SHOULD

- 两个独立区块（digest tags 与 repo tags）的折叠状态互不影响。

## 行为规格

- 默认态：气泡展示统计信息（tags 数量、扫描摘要）与操作按钮，不渲染列表正文。
- 展开态：点击「显示列表」后渲染完整列表，支持过滤与「复制全部 / 复制匹配」；再次点击收起。
- 独立区块：digest tags 与 repo tags 各自维护展开状态，互不联动。
- display 判定：`resolvedTag` 严格 semver → 用它；否则 raw tag 严格 semver → 用它；否则 `-`。`latest` 等浮动 tag 不进入 display，但保留在明细气泡。
- 气泡交互基座与拆分契约沿用 `docs/specs/split-version-popovers/SPEC.md`。

## 验收标准

- Given popover 打开且 tags 很多，When 默认展示，Then 不直接渲染长列表（无默认大段 `<pre>`），仅展示统计与操作按钮。
- Given 用户点击「显示列表」，When 列表展开，Then 可以看到完整 tags 列表；可过滤；可复制全部 / 匹配内容。
- Given 当前 `resolvedTag=latest` 且 raw tag 非严格 semver，When 渲染版本列 display，Then 不显示 `latest`，应显示 `-`，并可通过 popover 查看「无法推测」的原因。

## 验证

- `cd web && bun run lint` 通过。
- `cd web && bun run build` 通过。
- 手工验收：Storybook 中 `CurrentVersionPopover` / `VersionTagsPopover` 行为符合预期。

## 参考

- `docs/specs/split-version-popovers/SPEC.md`（当前/候选气泡拆分契约基座）
- `web/src/components/CurrentVersionPopover.tsx`
- `web/src/components/VersionTagsPopover.tsx`
- `web/src/versionDisplay.ts`
- `web/src/pages/OverviewPage.tsx`
- `web/src/pages/ServicesPage.tsx`
- `web/src/stories/components/CurrentVersionPopover.stories.tsx`
- `web/src/stories/components/VersionTagsPopover.stories.tsx`
- `docs/plan/zwsh7:version-popover-list-toggle/PLAN.md`（pending delete approval）
