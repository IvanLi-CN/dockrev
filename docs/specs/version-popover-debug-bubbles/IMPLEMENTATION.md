# Dockrev Web：版本气泡 debug 信息补齐 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: ServiceDetail banner 已改为 current / candidate 双 popover，trigger 不再显示 `?`/`标签=?`，digest tags 增加扫描摘要与「可能不完整」提示（PR #63）；`cargo test -p dockrev-api` 与 `web` lint 按计划通过。
- Legacy source: `docs/plan/dxdvu:version-popover-debug-bubbles/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1 ServiceDetail banner 改为可交互的 current / candidate popovers 已完成。
- M2 digest-tags 增加 scan summary，UI 展示摘要与「可能不完整」提示已完成。
- M3 最小验证（`cargo test -p dockrev-api` + `web` lint / build）与 Storybook 手工检查已完成。
- 扫描摘要字段经 `web/src/api.ts` 的 `ServiceDigestTagsScanSummary` 类型消费。
- 已知性能风险：tags 很多的镜像 digest-tags 扫描较慢，需依赖摘要与提示避免被误解为「列表缺失」。

## References

- `./SPEC.md`
- `docs/plan/dxdvu:version-popover-debug-bubbles/PLAN.md`
