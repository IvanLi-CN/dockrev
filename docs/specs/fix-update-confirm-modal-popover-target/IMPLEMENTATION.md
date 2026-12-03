# Dockrev Web/API：更新确认弹窗气泡层级与目标版本锁定 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 弹窗内 popover 层级、默认目标锁定 `initialTag`、candidates 在 floating tag 场景 semver-first 排序全部交付（PR #70），本地 `cargo test` 与 web lint/build/storybook 回归通过。
- Legacy source: `docs/plan/zt9ks:fix-update-confirm-modal-popover-target/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1 Web z-index 修复 + `UpdateTargetSelect` 默认目标锁定 `initialTag` 已完成。
- M2 API candidates 在 floating tag 场景 semver-first 排序 + 回归测试已完成。
- M3 Storybook Playwright 回归测试 + 最小验证通过。
- 验证记录（按计划）：`cargo test -p dockrev-api`、`cd web && bun run lint`、`cd web && bun run build`、`cd web && bun run build-storybook && bun run test-storybook`。
- 现状佐证：`web/src/App.css` 中 `.versionTagsPopover` 的 `z-index: 1100`，注释标明需高于 `z-index: 1000` 的 modal overlay。
- 已知变化：计划中的 `UpdateTargetSelect` 已不在当前代码中，目标版本行现由 `web/src/components/ServiceUpdateConfirmDetails.tsx` 承载。
- 残留风险：popover 使用 body portal，若后续新增更高层 overlay 仍可能被压住，需要继续以递增 z-index 或统一层级 token 维护。

## References

- `./SPEC.md`
- `docs/plan/zt9ks:fix-update-confirm-modal-popover-target/PLAN.md`
