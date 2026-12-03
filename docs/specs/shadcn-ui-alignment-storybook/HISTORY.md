# Dockrev：shadcn/ui 全量对齐与 Storybook Docs/Stories 补齐 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-07：创建规格，冻结 shadcn/ui 迁移范围、共享组件 inventory 与 Storybook docs 策略。
- 2026-03-07：完成 Tailwind v4 + shadcn/ui 基础设施接入，新增 `web/components.json`、`web/src/lib/utils.ts`、`web/src/components/ui/*`、Vite/TS alias 与主题 token 映射，并保留现有 dark/light 语义。
- 2026-03-07：完成 shared UI 迁移：`web/src/ui.tsx` 收缩为兼容 barrel + app-specific wrappers，`ConfirmProvider` 切换到 shadcn `AlertDialog`，版本浮层收敛到共享 `HoverPinnedPopover` 基座，页面内共享输入/选择/切换统一改到 shadcn primitives。
- 2026-03-07：完成 Storybook 覆盖补齐：primitives 采用 autodocs，复杂复合组件补 attached MDX，`Typography` / `Iconography` 组合文档落地。
- 2026-03-07：本地验证通过：`bun --cwd web lint`、`bun --cwd web build`、`bun --cwd web build-storybook -- --quiet`、`bun --cwd web test-storybook`。
- 2026-03-07：review-loop 修复 hover-open → click-pin 固定气泡回归，并恢复 `DeployWelcomePage` 中 switch 与 label 的可点击关联；Storybook smoke 新增 hover-pin 留存校验。
- 2026-03-07：创建 PR #147，补齐 `type:patch` / `channel:stable` 标签并合入 `origin/main` 最新主干；review-loop 阻塞项已清零，远端 checks 通过。
- 2026-03-08：补齐 Storybook 预览背景与 Docs 深色主题默认值，并为显式 light story 追加 `backgrounds.value`，避免 Docs 页白底吞掉浅色组件；本地再次验证 `lint/build/build-storybook/test-storybook` 通过。
- 2026-05-03：修复 ConfirmDialog `modalKvGrid` 长 digest 溢出：桌面默认弹窗提升到 760px，字段值列允许收缩，窄屏下 mono token 在值列内自动换行；新增 `ServiceUpdateLongDigest` Storybook 回归场景与视觉证据。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
