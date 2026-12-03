# Dockrev Web：版本候选 tags 气泡

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- Overview / Services 列表的版本展示会出现 `? → v0.8.8-arm64` 这类候选版本提示，而 registry 上存在多种形态的 tag（semver、arch 后缀、渠道/分支、sha 等）。
- 单行显示加 `title` tooltip 信息密度不足，难以确认「候选版本到底对应哪些 tag」，不利于定位版本号解析问题。

## 目标 / 非目标

### Goals

- 在列表的候选版本区域（`? → <candidate>`）支持悬浮或点击打开气泡，展示该版本对应的 tag 列表。
- 「该版本」定义为与候选 tag **digest 相同**的全部 tag，以 `GET /api/services/:id/candidates` 返回的候选集合为准。
- 可解释、可降级：digest 缺失时至少展示当前候选 tag 并说明无法聚合；接口失败时至少展示候选 tag 并说明原因。
- 交互不干扰行级跳转。

### Non-goals

- 不在本规格内修复「版本号解析不力」的问题。
- 不新增后端「全量 tag 列表 / 按 digest 反查所有 tag」的重型接口。

## 范围（Scope）

### In scope

- `OverviewPage` 与 `ServicesPage`：版本顶行替换为可交互触发器（hover / click）。
- 气泡组件：按 digest 聚合 tags，以 chip 形式展示；点击固定；`ESC` / 点空白关闭；portal 到 `document.body` 避免被列表裁切。
- 数据：懒加载 `/api/services/:id/candidates`（仅在气泡打开且 digest 已知时请求），前端完成 digest→tags 聚合。

### Out of scope

- `ServiceDetailPage` 的版本展示改造。

## 需求（Requirements）

### MUST

- 悬浮或点击候选版本区域即打开气泡，且气泡至少包含 `candidateTag`。
- 气泡展示同 digest 的 tag 列表；点击可固定。
- `ESC` 或点击空白处关闭。
- 气泡不被列表裁切（portal 到 `document.body`）。
- 在版本触发区域操作（hover / click / 关闭）不触发行点击进入 Service 详情。

## 行为规格

- 触发器：版本顶行 `? → <candidate>` 区域，hover 打开、click 固定，关闭沿用 hover 延迟关闭与固定态规则。
- 内容：`candidateDigest` 已知时，展示该 digest 对应的 tag 集合（chip 形式），`candidateTag` 置前；聚合以前端计算，数据源为 Dockrev 可见候选集合。
- 懒加载：气泡关闭或 digest 未知时不请求；打开后才拉取。
- 降级：`candidateDigest` 缺失 → 仅展示 `candidateTag` 并提示无法聚合更多标签；接口失败 → 展示 `candidateTag` 并提示失败原因。
- 层叠与裁切：气泡 portal 到 `document.body`，不受表格容器 `overflow` 裁切。
- 行交互隔离：版本区域内的指针与点击事件不冒泡为行跳转。

## 验收标准

- Given 某行存在候选版本且具备 `candidateDigest`，When 悬浮或点击候选版本区域，Then 气泡展示同 digest 的 tags 列表，且至少包含 `candidateTag`。
- Given `candidateDigest` 缺失或 candidates 接口失败，When 打开气泡，Then 仍展示 `candidateTag`，并以可读提示说明无法聚合更多标签。
- Given 用户在版本触发区域操作（hover / click / 关闭），Then 不会触发行点击进入 Service 详情（除非点击行的其他区域）。

## 验证

- `web` 的 `lint` 与 `build` 通过。
- 手工检查：窄屏与列表滚动情况下气泡不被明显裁切/遮挡。

## 参考

- `web/src/components/VersionTagsPopover.tsx`
- `web/src/components/HoverPinnedPopover.tsx`
- `web/src/pages/OverviewPage.tsx`
- `web/src/pages/ServicesPage.tsx`
- `web/src/api.ts`
- `web/src/stories/components/VersionTagsPopover.stories.tsx`
- `docs/plan/8fjbt:version-tags-popover/PLAN.md`（pending delete approval）
- `docs/specs/digest-tags-snapshot/SPEC.md`（当前 tag 数据源；`/api/services/:id/candidates` 已移除）
