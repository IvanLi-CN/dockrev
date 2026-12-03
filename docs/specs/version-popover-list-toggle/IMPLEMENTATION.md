# Dockrev Web：版本气泡列表默认折叠 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: active
- Implementation: 尚未实现；计划于 2026-02-11 冻结范围与验收标准，M1–M4 均未勾选，无验证结果可记录。
- Legacy source: `docs/plan/zwsh7:version-popover-list-toggle/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1 `CurrentVersionPopover` 的 digest tags 默认折叠（按需展开 + 过滤/复制不退化）：未开始。
- M2 `VersionTagsPopover` 的 digest tags / repo tags 默认折叠（两个区块互不影响）：未开始。
- M3 版本列 display 仅显示严格 semver 的 `resolvedTag`（避免 `latest` 等误导）：未开始。
- M4 最小验证（`web` lint / build）+ Storybook 手工检查：未开始。
- 已知缺口：无实现、无测试结果；本规格描述的是目标契约而非现状。
- 前置契约：默认展开的既有口径见 `docs/specs/version-popover-polish/SPEC.md` 与 `docs/specs/version-popover-debug-bubbles/SPEC.md`，本规格在其上调整默认展示。

## References

- `./SPEC.md`
- `docs/plan/zwsh7:version-popover-list-toggle/PLAN.md`
