# Dockrev Web：版本气泡可用性修复

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 版本气泡拆分（`docs/specs/split-version-popovers/SPEC.md`）之后仍有三类尾项：
  - 更新确认 modal 中残留原生 tooltip / `title`，或缺少「当前版本」气泡，无法查看当前版本为何显示 `?`。
  - digest tags 较多时可读性差，用户无法确认是否「完整列出」。
  - 存在冗余提示文案（例如「将拉取镜像并重启容器；失败可能触发回滚。」），信息密度不足。

## 目标 / 非目标

### Goals

- 移除更新确认 modal / Storybook 中的冗余提示文案，不影响确认信息密度。
- 更新确认 modal（Overview / Services / ServiceDetail）的「目标版本」行：当前版本 display 与 raw tag 均可点开 `CurrentVersionPopover`，不再依赖浏览器原生 tooltip。
- `CurrentVersionPopover` / `VersionTagsPopover`：digest tags 展示完整列表（可滚动）并支持过滤与复制；「推测/说明」改为简洁、事实导向。

### Non-goals

- 不改后端 `resolvedTag` / `resolvedTags` 的推测逻辑。
- 不改变更新目标候选的选择策略。

## 范围（Scope）

### In scope

- 更新确认 modal 的目标版本行版本展示（三个页面入口共用组件）。
- 两个版本气泡的 digest tags 列表展示、过滤、复制与文案精简。
- Storybook 用例与手工验收。

### Out of scope

- 候选选择策略与后端推测规则。
- 其他 modal 的文案布局。

## 需求（Requirements）

### MUST

- 更新确认 modal 的「目标版本」行不出现浏览器原生 tooltip；当前版本 display 与 raw tag 都能打开 `CurrentVersionPopover`。
- digest tags 数量很多时，气泡内可查看完整列表，并可复制全部；过滤后可复制匹配项。
- 当前版本为 `?` 时，气泡给出无法推测的关键原因（`resolvedTag` 缺失 / raw tag 非 semver / digest 未知 / 存在多 patch 等）。

### SHOULD

- 气泡说明文案保持事实导向，不重复表达同一推断。

## 行为规格

- 触发范围：更新确认 modal 的目标版本行内，当前版本 display 与 raw tag 分别是 `CurrentVersionPopover` 的触发器；hover / click 行为沿用既有基座（见 `docs/specs/split-version-popovers/SPEC.md`）。
- 列表展示：digest tags 默认渲染完整集合，容器设置 `max-height` 并在内部滚动，不得溢出 viewport。
- 过滤与复制：提供过滤输入；「复制全部」复制当前完整列表，「复制匹配」复制过滤结果。
- 文案：移除「将拉取镜像并重启容器；失败可能触发回滚。」这类冗余提示；`?` 的原因说明按事实分条列出。

## 验收标准

- Given 更新确认 modal 的「目标版本」行，When hover / click 当前版本或原 tag，Then 出现对应气泡，且不出现浏览器原生 tooltip（不依赖 `title`）。
- Given digest tags 数量很多，When 打开 popover，Then 可以看到完整列表并可复制全部；过滤后可复制匹配。
- Given 当前版本显示为 `?`，When 打开当前版本气泡，Then 可以看到无法推测的关键原因（`resolvedTag` 缺失 / raw tag 非 semver / digest 未知或存在多 patch 等）。

## 验证

- `cd web && bun run lint` 通过。
- `cd web && bun run build` 通过。
- 手动验收：Storybook / 页面交互符合预期。

## 参考

- `docs/specs/split-version-popovers/SPEC.md`（当前/候选气泡拆分与交互基座）
- `web/src/components/CurrentVersionPopover.tsx`
- `web/src/components/VersionTagsPopover.tsx`
- `web/src/components/ServiceUpdateConfirmDetails.tsx`
- `web/src/pages/OverviewPage.tsx`
- `web/src/pages/ServicesPage.tsx`
- `web/src/pages/ServiceDetailPage.tsx`
- `web/src/stories/components/CurrentVersionPopover.stories.tsx`
- `web/src/stories/components/VersionTagsPopover.stories.tsx`
- `web/src/stories/components/ServiceUpdateConfirmDetails.stories.tsx`
- `docs/plan/updxj:version-popover-polish/PLAN.md`（pending delete approval）
