# Dockrev Web：应用元信息页脚（版本 / 开源仓库 / 开发者）

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

- 作为运维/管理类工具，排查问题经常需要快速确认当前运行版本，并能一键跳转开源仓库查看提交、变更与发布说明。
- 此前 Web UI 没有可见的「版本 + 仓库链接 + 开发者」信息，只能通过命令行或额外文档查找。

## 目标 / 非目标

### Goals

- 在 AppShell 的固定页脚位置展示版本信息（来自 `GET /api/version`）、开源仓库地址与开发者信息。
- 展示保持克制：不抢夺主操作视线，但需要时能快速找到。
- 版本接口不可用时降级，且不影响 UI 其他功能。

### Non-goals

- 不新增独立的 About 页面。
- 不引入构建时版本注入或 commit hash 展示。

## 范围（Scope）

### In scope

- Web：在 AppShell（侧边栏页脚区域）增加 app meta 展示区（`SidebarAppMeta`）。
- Web：新增 `GET /api/version` 的 API 调用封装并接入展示。
- Storybook：补齐 mock API 对 `/api/version` 的响应，避免 story 运行时报错。

### Out of scope

- 后端 API 行为变更（只消费既有 `/api/version`）。
- 发布流程 / CI 口径调整。

## 需求（Requirements）

### MUST

- UI 上可见版本号，取 `/api/version` 返回的字符串。
- UI 上可见开源仓库 URL 与开发者信息，可点击并在新标签页打开。
- `/api/version` 失败（网络 / 401 / 500）时展示占位符（`-` 或等价形式），且不影响其他页面与功能。

## 行为规格

- 位置：侧边栏底部页脚区域；在不同分辨率与主内容滚动场景下仍可发现，布局不遮挡主内容。
- 版本：接口正常时原样展示返回值；请求失败时展示 `-`，不隐藏整块元信息。
- 链接：开源仓库与开发者信息渲染为可点击锚点，新标签页打开。

## 验收标准

- Given 打开任意 Dockrev Web 页面，When 页面渲染完成，Then 页脚出现「版本 / 开源仓库 / 开发者」信息，布局不遮挡主内容。
- Given `/api/version` 正常返回，Then 版本展示为该返回值。
- Given `/api/version` 返回失败（网络 / 401 / 500），Then 版本展示为 `-`（或等价占位），且 UI 其他功能不受影响。

## 验证

- Web：运行仓库约定 lint / typecheck / test 的最小集合。
- 手动：打开 Storybook 或本地 web，确认页脚元信息展示与链接可用。

## 参考

- `web/src/components/SidebarAppMeta.tsx`
- `web/src/Shell.tsx`
- `web/src/api.ts`
- `web/src/App.css`
- `web/src/stories/components/SidebarAppMeta.stories.tsx`
- `web/src/mock/dockrevMockApi/install.ts`
- `docs/plan/838ry:app-meta-footer/PLAN.md`（pending delete approval）
