# Dockrev：新版本通知记录表去重 + 通知内版本号展示 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-09：创建规格，冻结“通知记录表去重 + display tag 版本展示”的实现边界与验收标准。
- 2026-03-09：完成通知记录表、去重 reserve/finalize/reconcile 链路、payload display tag 扩展、中英文文档与回归测试。
- 2026-03-09：补强失效候选的二次校验、`pending -> superseded` 审计保留、以及“仅在候选消失已被权威确认时才释放 active 记录”的 fallback 语义。
- 2026-03-09：补充 compose sync 对未变化 service 保持 active dedupe 的约束，并记录 webhook 通知日志断言的异步收敛验证。
- 2026-03-09：合入最新 `main` 后重新同步规格，确认主线并入内容不改变本规格范围与验收口径。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
