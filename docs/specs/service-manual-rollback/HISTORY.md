# Dockrev：服务详情页手动回滚到升级前版本 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-04-05: 创建规格，冻结服务详情页手动 rollback 的范围、契约、Storybook 覆盖与视觉证据要求。
- 2026-04-05: 完成 rollback target API、服务详情页回滚按钮/确认弹窗、Storybook 场景、视觉证据与后端/前端验证；等待主人批准后推进 push/PR。
- 2026-04-05: 主人已批准视觉证据，PR #201 已创建并收敛到 merge-ready；latest head = `dde830d7405d7cacc8158b274779e90521b79d0b`。
- 2026-04-12: 修复服务详情页 rollback target 重刷竞态，补充后端回滚诊断日志、Storybook 竞态回归与新的视觉证据，要求重刷窗口只显示中性加载态而不回显旧 unavailable reason。
- 2026-04-12: 根据 review 与 CI 反馈补充 rollback target digest-mismatch 重试与旧 snapshot 保留策略，避免瞬时失败时丢失活跃 rollback 任务入口，并继续满足文件行数预算门禁。
- 2026-04-12: 收紧 rollback target 重试契约为“同代请求内有界重试 + 超限清空陈旧 target”，并把 GET rollback-target 的常态 miss 诊断降到 debug 以避免信息噪音。
- 2026-04-12: 补充瞬时 rollback refresh 错误在后续成功刷新后必须自动清除，避免页面长期残留过期错误文案。
- 2026-04-12: 补充 rollback target 重试耗尽或刷新失败时必须同步清空缓存的活跃 rollback job snapshot，避免页面继续暴露过期“回滚中/任务进行中”入口。
- 2026-04-12: 细化活跃 rollback job snapshot 处理：`full refresh` 失败时必须清空 fallback snapshot；`rollback-active-poll` 的瞬时请求失败保留最后一份活跃 job 快照继续自动轮询，但一旦 digest-mismatch 重试耗尽仍必须清空该快照，避免页面永久停留在过期“任务进行中…”状态。
- 2026-04-12: 与主干同步后，将 rollback 诊断相关回归测试在 `suite_09` / `suite_18` 之间重新分配，保持行为契约不变并继续满足文件行数预算门禁。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
