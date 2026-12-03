# Dockrev Web：版本气泡可用性修复 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 更新确认 modal 的目标版本行改用版本气泡、冗余提示文案移除、digest tags 完整列表 + 过滤/复制已交付（PR #63）；`web` lint 与 build 按计划通过。
- Legacy source: `docs/plan/updxj:version-popover-polish/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1 移除冗余提示文案 + 更新确认 modal 版本展示改为 popovers 已完成。
- M2 popovers 改为完整列表 + 过滤/复制 + 文案精简已完成。
- M3 最小验证（`web` lint / build）与 Storybook 手工检查已完成。
- 计划中的 `UpdateTargetSelect` 后续已重构为 `web/src/components/ServiceUpdateConfirmDetails.tsx`，目标版本行契约不变。
- digest tags 长列表使用 `max-height` + 内部滚动，避免溢出 viewport（计划风险项）。
- 后续演进：`docs/specs/version-popover-list-toggle/SPEC.md` 将默认完整展开改为默认折叠（待实现）；`docs/specs/fix-update-confirm-modal-popover-target/SPEC.md` 修复了 modal 内气泡层级与目标版本锁定。

## References

- `./SPEC.md`
- `docs/plan/updxj:version-popover-polish/PLAN.md`
