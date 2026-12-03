# Dockrev Web：当前/候选版本气泡拆分 + 移除原生 tooltip 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: Versions 行已拆分为当前/候选两个独立 popover，原生 `title` 移除，当前版本 digest→tags 完整列表补齐（PR #63）；`web` lint 与 build 按计划通过。
- Legacy source: `docs/plan/k7hsm:split-version-popovers/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1 拆分 Versions 行为当前/候选两个 popover（Services / Overview）已完成。
- M2 移除原生 tooltip + Storybook 回归/新增用例已完成。
- M3 最小验证（`web` lint / build）与手工检查已完成。
- M4 当前版本 digest 反查 tags（完整列表）已随同一 PR 补齐。
- 同系列后续演进：`docs/specs/version-popover-polish/SPEC.md`（modal 内的版本气泡、完整列表 + 过滤/复制）与 `docs/specs/version-popover-debug-bubbles/SPEC.md`（ServiceDetail banner、扫描摘要）在本契约之上叠加，未回退本条拆分与移除 tooltip 的结论。

## References

- `./SPEC.md`
- `docs/plan/k7hsm:split-version-popovers/PLAN.md`
