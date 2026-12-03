# Dockrev Web：版本候选 tags 气泡 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 候选版本 tags 气泡已交付（PR #45）：digest→tags 聚合、Overview / Services 接入、hover 打开 / click 固定 / `ESC` 与点空白关闭；`web` lint 与 build 按计划通过。
- Legacy source: `docs/plan/8fjbt:version-tags-popover/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1 气泡组件与数据聚合（digest→tags）已完成。
- M2 Overview / Services 接入 + 样式与可用性（hover / click / 关闭）已完成。
- M3 最小验证（`web` lint / build）与截图/手工检查已完成。
- 降级路径覆盖：`candidateDigest` 缺失、candidates 接口失败时仍展示 `candidateTag` 并给出提示。
- 已知后续变化：`/api/services/:id/candidates` 接口后续已从 API 移除（见 `crates/dockrev-api/src/api/tests/suite_02.rs` 中 `service_candidates_endpoint_is_removed`），本规格保留当时的契约口径。
- 触发区命中范围后续由 `docs/specs/tag-popover-trigger-text-only/SPEC.md` 收窄为仅文本。

## References

- `./SPEC.md`
- `docs/plan/8fjbt:version-tags-popover/PLAN.md`
