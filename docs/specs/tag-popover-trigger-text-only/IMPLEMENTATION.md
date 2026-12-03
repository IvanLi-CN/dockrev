# Dockrev Web：版本 tags 气泡触发区域仅文本生效 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: trigger 命中区域已收窄为仅文本（`VersionTagsPopover`），空白误触消除（PR #62）；`web` lint 与 build 按计划通过。
- Legacy source: `docs/plan/9as6k:tag-popover-trigger-text-only/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1 调整 trigger 命中区域（仅文本生效）已完成。
- M2 最小验证（`web` lint / build）与手工检查已完成。
- 内容渲染、候选加载、digest→tags 聚合均未改动，仅命中范围变化。
- 已知权衡：命中区域变小可能降低 hover 可达性，click 固定作为补充路径。

## References

- `./SPEC.md`
- `docs/plan/9as6k:tag-popover-trigger-text-only/PLAN.md`
