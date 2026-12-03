# Dockrev：固定 5 并行检查 + 双层任务进度 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-02-24: 创建规格并冻结范围与验收口径。
- 2026-02-24: 完成实现与本地验证（cargo test + web lint/build）。
- 2026-02-24: 快车道交付完成（PR #90，CI 全绿，review-loop 无 P0/P1 阻塞）。
- 2026-06-22: 修正 `stack/all update` batch pull 的进度语义；无可解析 pull 证据时使用显式 `plannedPercent: null` 驱动 UI 进入 indeterminate，避免 synthetic service 预推进造成的虚高百分比。
- 2026-07-06: 增加真实 Docker/Compose pull 下载明细；共享测试机验证 service 与 stack 更新均能产生 `download.currentBytes`，缺少可证明总量时保持 indeterminate。
- 2026-07-08: 将 Docker/Compose layers 完成数纳入保守 pull 进度证据；仍优先真实字节比例，缺少任何可解析证据时继续保持 indeterminate。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
