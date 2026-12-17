# 公开导航页 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里记录实现覆盖、交付进度与 rollout 相关事实。

## Current Status

- Implementation: 已实现，本地验证通过；尚未部署到生产实例。
- Lifecycle: active
- Catalog note: 已实现；公开导航页、`/overview` 迁移、Compose 标签显式公开与匿名读取边界已落地。

## Implementation Coverage

- `REQ-PNP-001`: `web/src/routes.ts`、`web/src/routeContract.ts`、`web/src/App.tsx`、`web/src/main.tsx`、`web/src/pages/UnauthorizedPage.tsx`、`web/vite.config.ts`；`/` 渲染独立公开页，控制台 Overview 为 `/overview`，无鉴权重定向，401/403 阻断页提供返回导航页入口。
- `REQ-PNP-002`: `crates/dockrev-api/src/api/public_navigation.rs`、`web/src/pages/PublicNavigationPage.tsx`；只输出分类、图标、名称、描述、链接与公开状态，过滤归档/缺失/无效 href 服务，空集显示空态。
- `REQ-PNP-003`: `crates/dockrev-api/src/compose.rs`、`crates/dockrev-api/src/discovery_compose.rs`、`crates/dockrev-api/src/api/types/core.rs`；`homepage.public=true` 随 `homepage.*` 标签解析、合并并持久化，默认隐藏，无管理配置界面或写接口。
- `REQ-PNP-004`: `crates/dockrev-api/src/api/public_navigation.rs`、`web/src/pages/PublicNavigationPage.tsx`；公开状态仅取 `running|stopped|partial|unknown`，60 秒内自动刷新并按焦点恢复刷新，不可观测时显示 `unknown`。
- `REQ-PNP-005`: `crates/dockrev-api/src/api/public_navigation.rs`、`web/src/pages/PublicNavigationPage.tsx`；401 登录/未登录、403 身份与退出、管理员与公开模式的管理入口按矩阵渲染，不暴露允许名单。
- `REQ-PNP-006`: `web/src/publicNavigationCommands.ts`、`web/src/pages/PublicNavigationPage.tsx`；非管理员面板只含分类、服务、登录/退出；管理员与公开模式复用控制台命令并叠加公开导航入口。
- `REQ-PNP-007`: `web/src/pages/PublicNavigationPage.tsx`；复用现有 `ThemePreferenceControl` 与全局主题偏好。
- `REQ-PNP-008`: `crates/dockrev-api/src/api/mod.rs`、`crates/dockrev-api/src/api/homepage_icons.rs`、`web/src/authBoundary.ts`；新增匿名公开读取面，图标代理允许匿名白名单读取，其余管理 API 与 `/overview` 仍要求授权。

## Verification commands

- `cargo test -p dockrev-api`：1165 passed，0 failed，1 ignored。
- `bun test`（`web/`）：334 passed，0 failed。
- `bun run build`（`web/`）：通过；包含前端测试、TypeScript 与生产构建。
- `bun run build:demo` + `bun run test:demo-site`：通过。
- `bun run e2e -- --project=desktop e2e/demo-site.spec.ts`：24 passed，1 skipped（desktop）。
- `bun run e2e -- --project=mobile e2e/demo-site.spec.ts`：24 passed，1 skipped（mobile）。
- `spec_contract_check.ts --path docs/specs/public-navigation-page/SPEC.md`：通过。
- 视觉证据：`docs/specs/public-navigation-page/assets/public-navigation-1440.png` 与 `public-navigation-393.png`，来自本地 demo 构建；公开页账号入口已验证可进入 `/overview`。

## Coverage / rollout summary

- 公开页 `/` 与 `/overview` 路由已切换；旧 `/` 管理员书签会落到公开页，需要通过账号区进入控制台。
- 公开可见性默认关闭；已有服务需在 Compose 增加 `homepage.public=true` 并完成一次 discovery 才会公开。
- 未改动生产部署；未记录外部实例 rollout。

## Remaining Gaps

- 尚未执行生产实例上的 discovery 标签回归与真实 Docker 状态渲染回归。
- Storybook 全量交互回归未运行；页面级视觉证据来自 `ui_demo`。
- 公开读取性能尚未在大量 stack/public service 的生产数据上测量；当前每次读取按公开 stack 走既有 lifecycle snapshot 协调器。

## Related Changes

- 决策记录：[ADR 0026](../../adr/0026-public-navigation-page.md)、[ADR 0027](../../adr/0027-public-visibility-compose-label.md)。
- 需求合同：[SPEC.md](./SPEC.md)。

## References

- `./SPEC.md`
- `./HISTORY.md`
