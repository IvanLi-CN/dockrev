# Dockrev：修复 Update Job 回滚后的 digest 摘要与健康进度误报 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-24
- Last: 2026-03-25

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 冻结 rolled_back summary 契约，补齐 `finalDigests` 与 `rollback`。
- [x] M2: 修正 health rollback 进度状态机，不再误发 `HealthDone`。
- [x] M3: 补齐 updater / API 回归测试，覆盖 health rollback 与其他 rollback 路径。
- [x] M4: 补齐 Job Detail Storybook rollback 场景与视觉证据。
- [x] M5: 快车道推进到 latest PR merge-ready。

## References

- `./SPEC.md`
