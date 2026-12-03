# Dockrev：Telegram 群组支持与 Bot Token 脱敏改造 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-03: 新建规格，冻结范围为“单 `chatId` 群组支持 + Bot token 脱敏 + Settings 交互改造”。
- 2026-03-03: 完成后端通知契约改造：`botToken` 不回传，新增 `botTokenConfigured`，`chatId` 明文返回；并为 legacy 掩码与字段缺失场景增加兼容合并逻辑。
- 2026-03-03: 完成前端 Settings Telegram 区块改造：密码输入框、眼睛切换、固定 16 位圆点掩码、`chatId` 明文编辑、保存前归一化。
- 2026-03-03: 完成回归验证：`cargo test -p dockrev-api`、`bun run --cwd web lint`、`bun run --cwd web build` 全部通过。
- 2026-03-03: 执行 codex review 闭环并修复审查问题（旧掩码兼容、字段缺失保留语义、文档契约与 mock 语义对齐）。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
