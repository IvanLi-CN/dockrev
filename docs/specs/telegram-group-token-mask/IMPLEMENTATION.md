# Dockrev：Telegram 群组支持与 Bot Token 脱敏改造 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-03
- Last: 2026-03-03

## 里程碑（Milestones / checklist）

- [x] M1: 新增规格并登记到 `docs/specs/README.md`。
- [x] M2: 后端契约改造（bot token 不回传，chatId 明文，botTokenConfigured）。
- [x] M3: 前端 Telegram 输入交互改造（密码框 + 眼睛按钮 + 固定圆点掩码）。
- [x] M4: 测试与构建验证通过。

## References

- `./SPEC.md`
