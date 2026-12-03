# Dockrev Web：记住更新候选页视图状态

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 更新候选页存在“筛选标签（filter/tab）+ 按 stack 折叠的服务列表”交互。
- 现状：刷新或重新访问后，筛选标签与展开/折叠状态会丢失，影响连续操作与分享链接。

## 目标 / 非目标

### Goals

- 选中的筛选标签写入 URL，并在重新访问/刷新/前进后退时正确恢复。
- 记住服务列表中各 stack 的展开/折叠状态，并按筛选标签分别保存与恢复（不同标签互不影响）。
- URL 中的标签参数非法/缺失时有合理降级（回退默认标签）。

### Non-goals

- 不引入后端改动/存储；不做跨设备同步（仍以浏览器本地存储为准）。
- 不改变现有标签的业务含义与数据来源。

## 范围（Scope）

### In scope

- Web 路由：在候选页 URL 上加入/读取筛选参数来表达当前标签；标签切换时更新 URL（支持浏览器 back/forward）。
- UI 状态持久化：将 stack 的展开/折叠状态持久化到 `localStorage`（或现有持久化方案）；key 设计包含当前标签，避免不同标签互相污染；数据加载后应用持久化状态（优先于默认展开策略）。
- 适配：候选数据变化导致 stack 不再存在时，持久化状态应自动忽略（避免报错）。

### Out of scope

- 迁移/重命名现有路由结构（除非必须）。
- 为每个用户账号做服务端持久化。

## 需求（Requirements）

### MUST

- 当前筛选标签反映在 URL 查询参数中；刷新/重新访问/前进后退时按 URL 恢复。
- stack 展开/折叠状态按筛选标签隔离持久化；切换标签不继承其他标签的状态。
- URL 标签参数非法/未知时回退默认标签且不报错。

### SHOULD

- 持久化写入仅在交互时发生（必要时去抖），避免频繁写入 `localStorage`。
- 使用稳定的 stack 标识（如 stack id/slug）；对重名/空值有明确 fallback。

## 行为规格

- URL 参数：`updates` 查询参数承载筛选标签，取值受限于已定义的筛选项；默认筛选 `all` 不写入参数（删除该参数）。
- 持久化 key 形如 `dockrev:overview:updateCandidates:collapsed:v1:<filter>`，值为 `{ [stackId]: boolean }` 的 JSON。
- 导航：`popstate` 时重新读取 URL 筛选并恢复对应折叠状态。
- 数据加载：新的 stack 状态以持久化值为准；不存在的 stack 键被忽略，不报错。
- 降级：URL 参数缺失或不在允许集合内时回到 `all`。

## 验收标准

- Given 在更新候选页选择标签 `需确认`，
  When 刷新页面或复制链接重新打开，
  Then 页面仍停留在 `需确认` 标签，并且 URL 明确包含该标签参数。
- Given 在标签 A 下把 stack `ai` 折叠，
  When 刷新页面或重新访问，
  Then 标签 A 下 `ai` 仍保持折叠；且切换到标签 B 时不会继承标签 A 的折叠状态。
- Given URL 中的标签参数未知/非法，
  When 打开页面，
  Then 页面回退到默认标签，且不报错。

## 验证

- CI：依赖仓库现有的 web lint/build + Storybook gating（确保可构建且 Storybook 测试通过）。
- Manual：按验收标准做刷新/重新访问/back-forward 的回归验证。
- Quality gate：`web` 的 typecheck/build 至少通过一项（以仓库已有脚本为准）。

## 参考

- `web/src/pages/overviewHelpers.tsx`
- `web/src/pages/useOverviewPageState.tsx`
- `web/src/pages/OverviewPage.tsx`
- `web/src/components/UpdateCandidateFilters.tsx`
- `docs/plan/43fyu:persist-candidates-view-state/PLAN.md`（pending delete approval）
