# Dockrev Web：当前/候选版本气泡拆分 + 移除原生 tooltip

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- Versions 单元格使用 `VersionTagsPopover` 展示 `? → <candidate>` 的 tags，触发器上仍保留浏览器原生 tooltip（`title`）。
- 浏览器原生 tooltip 会遮挡阅读；当前/候选共享同一个气泡，导致看不到当前版本为何显示 `?`。

## 目标 / 非目标

### Goals

- 移除 Versions 行的浏览器原生 tooltip（不再使用 `title`）。
- 将 Versions 行拆分为两个独立气泡：
  - 当前版本（左侧，可能是 `?`）：展示 raw tag / resolvedTag / digest / resolvedTags，并解释为什么是 `?`。
  - 候选版本（右侧 tag）：继续展示该候选 digest 对应的所有 tags。
- 当前 digest 已知时，当前版本气泡额外展示「该 digest 所有标签」（完整列表），用于校验版本推测。
- 保持交互：hover 打开、click 固定、`ESC` / 点外部关闭；行点击进入 Service 详情不受影响。

### Non-goals

- 不改后端推测逻辑（`resolvedTag` / `resolvedTags` 的生成规则不变）。
- 不重新设计 modal 预览中的 tooltip / title。

## 范围（Scope）

### In scope

- `ServicesPage` / `OverviewPage` 版本列的交互拆分。
- 新增 `CurrentVersionPopover` 组件；`VersionTagsPopover` trigger 不再使用 `title`。
- Storybook：更新 / 新增用例覆盖上述交互。

### Out of scope

- Service 详情页 banner / 说明文案的改动。

## 需求（Requirements）

### MUST

- 版本行不再出现浏览器原生 tooltip。
- 当前版本与候选版本各自拥有独立触发器与独立气泡，互不影响。
- 当前版本气泡展示 raw tag / resolvedTag / digest，并在显示 `?` 时明确给出原因。
- 当前 digest 已知时，当前版本气泡展示该 digest 的全部标签。

### SHOULD

- 字段缺失时明确展示「未知/缺失」，而不是留空或静默省略。

## 行为规格

- 触发器划分：同一版本行内，左侧为当前版本（`?` 或 resolved tag），右侧为候选 tag；两侧分别打开各自气泡。
- 当前版本气泡内容：raw tag、`resolvedTag`、digest、`resolvedTags`；当 digest 已知时追加该 digest 的完整 tag 列表（不受候选列表截断/过滤影响）。
- `?` 解释：当当前版本无法推测时，气泡内说明关键原因，而不是只标一个问号。
- 候选版本气泡内容：该候选 digest 关联的 tags，契约见 `docs/specs/version-tags-popover/SPEC.md`。
- 交互基座：hover 打开 / click 固定 / `ESC` 与外部点击关闭沿用既有 popover 基座（`HoverPinnedPopover`），本规格不重述。
- 行交互：版本触发区域内的操作不触发行跳转。

## 验收标准

- Given Services / Overview 列表存在 `? → vX.Y.Z` 的版本行，When 鼠标悬停或点击在版本行上，Then 不出现浏览器原生 tooltip（`title`）。
- Given 同一版本行，When hover / click 在左侧当前版本（`?` 或 resolved tag）上，Then 打开「当前版本」气泡，能看到 raw tag / resolvedTag / digest，并说明显示 `?` 的原因。
- Given 当前版本气泡存在 digest，When 打开气泡，Then 能看到「该 digest 所有标签」，用于排查当前 digest 对应的真实版本。
- Given 同一版本行，When hover / click 在右侧候选 tag 上，Then 打开「候选版本 tags」气泡，内容与候选 digest 相关。

## 验证

- `cd web && bun run lint` 通过。
- `cd web && bun run build` 通过。
- 手工验收：Services / Overview 两页交互符合预期。

## 参考

- `web/src/components/CurrentVersionPopover.tsx`
- `web/src/components/VersionTagsPopover.tsx`
- `web/src/components/HoverPinnedPopover.tsx`
- `web/src/pages/OverviewPage.tsx`
- `web/src/pages/ServicesPage.tsx`
- `web/src/stories/components/CurrentVersionPopover.stories.tsx`
- `web/src/stories/components/VersionTagsPopover.stories.tsx`
- `docs/specs/version-tags-popover/SPEC.md`（气泡交互与候选 tags 契约基座）
- `docs/plan/k7hsm:split-version-popovers/PLAN.md`（pending delete approval）
