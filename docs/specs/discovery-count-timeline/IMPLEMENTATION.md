# Dockrev：发现次数气泡改为版本时间线 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-21
- Last: 2026-04-10

## 里程碑（Milestones / checklist）

- [x] M1: `services.current_runtime_started_at` 持久化与 authoritative runtime 写入点打通。
- [x] M2: discovery timeline API 与 count-parity 聚合逻辑完成。
- [x] M3: 共享 `DiscoveryHistoryPopover` 接入 `StatusRemark` 与 `AggregateUpdatePreviewList`。
- [x] M4: backend/web/storybook 回归通过，并补齐 PR 视觉证据。

## References

- `./SPEC.md`
