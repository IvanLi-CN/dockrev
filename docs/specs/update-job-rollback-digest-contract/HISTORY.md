# Dockrev：修复 Update Job 回滚后的 digest 摘要与健康进度误报 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-24: 创建规格，冻结 health rollback 的 digest 契约、进度口径与 Storybook 验收面。
- 2026-03-24: 已完成后端状态机修复、`newDigests/finalDigests/rollback` 契约落地、updater/API 回归测试，以及 `Pages/JobDetailPage/HealthRollback` Storybook 视觉证据。
- 2026-03-25: 主人已批准提交视觉证据，PR #183 已创建并补齐 `type:patch` / `channel:stable` 标签，等待远端 checks 收敛后进入 merge-ready。
- 2026-03-25: PR #183 已通过 checks 并进入 merge-ready，规格状态收口为已完成。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
