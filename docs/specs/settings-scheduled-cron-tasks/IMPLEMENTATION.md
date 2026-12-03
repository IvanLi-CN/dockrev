# Dockrev：设置页新增 Cron 定时任务（定期检查更新 + Webhook 巡查）+ /queue 模块名修正 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-05
- Last: 2026-03-05

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: DB settings 新增 schedule 列 + migrate + defaults
- [x] M2: Settings API types 与 get/put 扩展（含 cron 校验与错误 reason）
- [x] M3: Cron scheduler：定期 check + GHCR audit（替换原 interval audit）
- [x] M4: 容器/部署：tzdata + `TZ=Asia/Shanghai`
- [x] M5: Web：SettingsPage UI + api types + storybook mock 同步
- [x] M6: Web：/queue 模块名统一为“任务队列”
- [x] M7: 测试与回归：`cargo test -p dockrev-api` + `bun test` + `bun run --cwd web build`

## References

- `./SPEC.md`
