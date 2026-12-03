# Storybook：组件覆盖与主题切换 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 以 Vite + React 为基线接入 Storybook，只落在 `web/package.json`，不改仓库根 Node 工具链：避免为 Storybook 引入额外框架或根级工具链分叉。
- 主题口径固定为 `light` / `dark`，并通过统一 DOM hook（`data-theme` + `color-scheme`）同时服务 Storybook 与 App：单一机制保证预览与真实应用一致，避免两套主题实现漂移。
- 应用主题从“仅 `prefers-color-scheme`”提升为显式可设置并持久化：评审与用户需要可复现的主题状态，系统偏好不可控。
- 用“代表性状态”（Base / Disabled / Loading / Empty / Error / Variants）替代穷举 props 组合：控制范围膨胀，同时保证关键状态可评审。
- 拒绝引入 Chromatic 等视觉回归平台与截图基线、拒绝发布/托管 Storybook：先把本地开发与 CI 校验跑通，部署与回归平台另开计划。
- 风险与约束：
  - 当时 `web/src` 仍处 Vite 模板状态，缺少 layout/pages/components 实际目录；明确避免“为 Storybook 而重构”的范围膨胀。
  - 若后续采用 DaisyUI 的 `data-theme` 体系，`light` / `dark` 命名不能与 DaisyUI 主题名冲突；必要时在 Storybook 侧做映射层而不回退口径。
  - Storybook tests 纳入 CI 会引入 Playwright 依赖与额外耗时，需要控制并行度与超时。
- 后续事实：
  - `no-default-ports` 将 Storybook dev / test-storybook 端口从默认 `6006` 改为预留高位端口（`50884`–`50887` 区间）。
  - `bun-migration` 将命令与锁文件迁移到 Bun；`test-storybook` 在 Bun runtime 下以 `The superclass is not a constructor` 失败，最终改为 Playwright 驱动的 Storybook smoke 以满足“不依赖 node”的验收标准。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
