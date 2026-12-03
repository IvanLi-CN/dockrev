# Dockrev：顶部用户信息入口弹层

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 桌面壳层此前将身份入口放在顶部右侧，既与详情页顶部操作竞争空间，也无法在侧栏折叠时保留稳定入口。
- 现有仓库已经在 `GET /api/settings.auth` 中返回当前用户、当前组、鉴权模式与命中方式，但这些运行态细节只出现在设置页，只读信息离日常入口太远。
- 现有 UI 已具备 hover-open / click-pin 的 popover 基座，因此这次 follow-up 需要复用已有 auth 真相源与交互，而不是重新设计一套新的认证 UI。

## 目标 / 非目标

### Goals

- 桌面身份入口放在主导航底部元信息区首位，默认优先显示当前身份，而不是认证系统名；折叠时保留头像图标入口。
- 桌面端继续使用 hover-open / click-pin；移动端不在页头放身份入口，在设置首页用不超过 `100px` 的账户摘要展示当前身份，不新增后端 API。
- 移动端设置首页只展示设置分类，具体配置通过可路由的二级页面承载；桌面端保留现有双栏设置。
- 在弹层中只读展示当前用户、当前组、认证来源、鉴权模式、命中方式、用户头与组头。
- 让 `AppShell` 桌面侧栏、移动顶栏与 `SupervisorMisroute` 继续使用同一组件与同一文案映射。
- 补齐 Storybook 组件态与壳层集成态，并把最终视觉证据写入本 spec。

### Non-goals

- 不修改设置页鉴权卡片的字段与运行时只读语义。
- 不新增用户管理、RBAC、allowlist 编辑入口或其他配置型交互。
- 不修改 `GET /api/settings`、401 payload、数据库或服务端鉴权逻辑。

## 范围（Scope）

### In scope

- `web/src/App.tsx`
- `web/src/Shell.tsx`
- `web/src/components/HoverPinnedPopover.tsx`
- `web/src/components/TopbarUserIdentity.tsx`
- `web/src/components/SettingsMobileIdentity.tsx`
- `web/src/components/SettingsMobileNavigation.tsx`
- `web/src/components/ui/avatar.tsx`
- `web/src/pages/SettingsPage.tsx`
- `web/src/routes.ts`
- `web/src/topbarAuthIdentity.ts`
- `web/src/App.css`
- `web/src/stories/components/TopbarUserIdentity.stories.tsx`
- `web/src/stories/layouts/AppShell.stories.tsx`
- `web/src/stories/pages/SettingsPage.stories.tsx`
- `docs/specs/README.md`

### Out of scope

- `web/src/pages/UnauthorizedPage.tsx`
- 后端 auth payload / API contract / config schema

## 接口契约（Interfaces & Contracts）

| 接口（Name） | 类型（Kind） | 范围（Scope） | 变更（Change） | 契约文档（Contract Doc） | 负责人（Owner） | 使用方（Consumers） | 备注（Notes） |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `GET /api/settings` auth payload | HTTP API | external | Reuse | None | api | web | 继续复用现有 auth 真相源，不新增字段 |
| `TopbarAuthIdentity` | UI view-model | internal | Add | None | web | `App.tsx` / `AppShell` / Storybook | 统一映射 trigger label 与弹层字段 |
| `TopbarUserIdentity` | UI component | internal | Add | None | web | `AppShell` / `SupervisorMisroute` / Storybook | 共享顶部身份入口 |

## 验收标准（Acceptance Criteria）

- Given 当前请求已识别 `currentUser=alice`，When 桌面 AppShell 渲染侧栏身份入口，Then 展开态触发器默认显示 `alice`，而不是 `鉴权：Forward Auth`。
- Given 当前请求没有用户头但有组命中，When 页面渲染顶部入口，Then 触发器显示 `组：<首个组>`。
- Given 当前请求是开发环境匿名路径，When 页面渲染顶部入口，Then 触发器显示 `匿名开发`。
- Given 用户在桌面端 hover 或 click 侧栏身份入口，When 弹层展开，Then 固定显示当前用户、当前组、认证来源、鉴权模式、命中方式、用户头与组头；缺失字段统一回退 `-`。
- Given 用户再次 click 已 pin 的身份入口，When 弹层仍展开，Then 触发器关闭弹层而不是再次 pin。
- Given 用户点击 `Esc` 或弹层外部区域，When popover 已打开，Then 弹层关闭。
- Given 页面宽度 <= 960px，When AppShell 顶栏渲染，Then 不渲染用户头像或身份入口。
- Given 页面宽度 <= 960px，When 系统设置首页加载完成，Then 当前账户摘要作为设置内容的第一项展示，高度不超过 `100px`，并复用 Radix Avatar 与现有认证数据。
- Given 页面宽度 <= 960px，When 系统设置首页加载完成，Then 只显示设置分类入口，不平铺具体配置卡片，也不显示顶部保存操作。
- Given 用户打开任一设置分类，When 二级路由加载完成，Then 只显示对应配置与返回设置首页的入口。
- Given 页面跨越 `960px` 断点，When AppShell 切换身份入口位置，Then 非当前断点的入口与其 portal 弹层均不保留。
- Given `AppShell` 与 `SupervisorMisroute` 都渲染身份入口，When 展示身份信息，Then 两处使用同一组件与同一文案映射。

## 非功能性验收 / 质量门槛（Quality Gates）

### Testing

- `bun run lint`
- `bun run build`
- `bun run test-storybook`

### Storybook

- `Components/TopbarUserIdentity`
- `Layouts/AppShell`
- `Pages/SettingsPage`

## Visual Evidence

- Storybook canvas: 触发器文案优先级与三种命中态。
  ![顶部用户身份触发器状态矩阵](./assets/topbar-user-identity-states.png)
- Storybook canvas: 移动端紧凑入口与详情弹层展开态。
  ![顶部用户身份移动端紧凑入口](./assets/topbar-user-identity-mobile.png)
- Mock-only ui_demo: `393 × 852 CSS px` 移动端设置首页，账户摘要高度为 `76px`，下方只显示设置分类入口。
  - source_type: `ui_demo`
    target_program: `mock-only`
    capture_scope: `browser-viewport`
    requested_viewport: `393x852`
    viewport_strategy: `devtools-emulate`
    margin_policy: `trim_only`
    evidence_surface: `page`
    sensitive_exclusion: `N/A`
    submission_gate: `pending-owner-approval`
    state: `mobile settings index`
PR: none
  ![移动端设置首页](./assets/mobile-settings-identity-first-393x852.png)
- Mock-only ui_demo: `393 × 852 CSS px` 账户与鉴权二级页面，仅渲染该分类的配置与返回入口。
  - source_type: `ui_demo`
    target_program: `mock-only`
    capture_scope: `browser-viewport`
    requested_viewport: `393x852`
    viewport_strategy: `devtools-emulate`
    margin_policy: `trim_only`
    evidence_surface: `page`
    sensitive_exclusion: `N/A`
    submission_gate: `pending-owner-approval`
    state: `mobile account settings subpage`
PR: none
  ![移动端账户与鉴权二级页面](./assets/mobile-settings-account-subpage-393x852.png)
- Storybook canvas: 正常概览页首屏布局中的顶部身份入口展开态。
  ![概览页顶部用户身份弹层](./assets/overview-layout-topbar-user-popover.png)
- Mock-only ui_demo: 折叠桌面侧栏的头像入口与 portal 浮层。
  - source_type: `ui_demo`
    target_program: `mock-only`
    capture_scope: `browser-viewport`
    requested_viewport: `1440x900`
    viewport_strategy: `controlled-browser-viewport`
    sensitive_exclusion: `N/A`
    submission_gate: `approved`
    state: `collapsed desktop sidebar with identity popover open`
PR: include
  ![折叠侧栏用户身份浮层](./assets/sidebar-user-identity-collapsed.png)

## 风险 / 开放问题 / 假设（Risks, Open Questions, Assumptions）

- 假设：现有 `GET /api/settings.auth` 将继续稳定返回 `authorizationMode`、`currentUser`、`currentGroups`、`matchedBy` 与请求头名。
- 风险：401 `AuthRequiredDetails` 当前不携带 `matchedBy`，因此未授权回退态的“命中方式”可能显示为 `-`；这属于既有 API 边界内的预期降级。
