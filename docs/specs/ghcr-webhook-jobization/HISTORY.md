# Dockrev：GHCR Webhook 自动任务化 + 队列可见 + SSE 进度 + 24h 巡检 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-02-28: 新建规格，冻结 GHCR webhook Job 化范围、状态机与 UI 入口。
- 2026-02-28: 完成后端 worker/scheduler、API 语义切换、DB 字段扩展与前端三页面联动。
- 2026-02-28: 新增/更新测试覆盖 queued 恢复、enqueue 行为与 overview 聚合返回。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
