# Dockrev：标签页恢复后自动补拉更新候选 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-14
- Last: 2026-03-15

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 新增共享恢复补拉控制层，并对恢复 burst / in-flight queue 做去重约束。
- [x] M2: Overview / Services / ServiceDetail 接入共享 hook，复用现有 refresh 路径。
- [x] M3: `bun test` / `lint` / `build` 通过，覆盖恢复补拉关键时序。
- [x] M4: `chrome-devtools` 浏览器 smoke 完成，确认列表与详情页恢复补拉的真实交互证据。

## References

- `./SPEC.md`
