# Storybook：组件覆盖与主题切换 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 已交付 `web/` Storybook（React + Vite）接入、toolbar 主题切换、应用显式主题与持久化、代表性状态 stories，并把 `build-storybook` + `test-storybook` 纳入 CI（2026-01-20）。
- Legacy source: `docs/plan/0002:storybook-theme-switching/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- 在 `web/` 集成 Storybook（React + Vite）并可启动：`npm run storybook`。
- Storybook toolbar 主题切换（`light` / `dark`）对所有 stories 生效，切换 stories 时保持。
- 应用显式主题支持（`light` / `dark`），提供 UI 切换入口并持久化，与 Storybook 共用 `data-theme` + `color-scheme` 机制。
- 落地 stories 组织规范与示例（目录/命名/新增方式）。
- 为实现当下 in-scope 的 layout/pages/components 补齐 stories 与“代表性状态”覆盖。
- CI 增加 `build-storybook` + `test-storybook` 校验；`npm run lint` 与 `npm run build` 保持通过。
- 更新 `web/README.md` 与受影响的计划/文档说明。
- 已知后续变化：命令口径随后由 `bun-migration` 迁移为 Bun（`bun run ...`），test-storybook 在 Bun runtime 下不兼容后改为 Playwright 驱动的 Storybook smoke；端口策略由 `no-default-ports` 改为高位固定端口。

## References

- `./SPEC.md`
- `docs/plan/0002:storybook-theme-switching/PLAN.md`
