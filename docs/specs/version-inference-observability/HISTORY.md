# Dockrev：版本推测可观测性与缓存状态补齐 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-02-25: 口径重置为“overview + 队列入口 + 缓存列表 + 30 天 GC”，移除 missing/SSE 作为验收前置。
- 2026-02-25: 完成后端 overview 契约收敛（去 missing 口径、summary=snapshotsTotal+状态计数）、worker/DB GC 能力与前端路由迁移（`/queue/version-inference`）、页面轮询策略、队列卡片与 Storybook 场景补齐；通过 `cargo test -p dockrev-api`、`bun run --cwd web lint`、`bun run --cwd web build`。
- 2026-02-25: 按反馈将 `/queue/version-inference` 页面更新机制切到 SSE 事件驱动，移除高频/低频轮询；页面保持“统一状态列表（进行中 + 缓存）”展示口径。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
