# Dockrev：进度条全局平滑（420ms） 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-02-26: 创建规格并冻结范围、验收标准与质量门槛。
- 2026-02-26: 完成 `web/src/App.css` 进度条平滑改动（三类 fill 统一 220ms easing，indeterminate 显式禁用 transition，reduced-motion 下关闭新增 transition）。
- 2026-02-26: 本地验证通过（`bun run --cwd web lint`、`bun run --cwd web build`、`bun run --cwd web build-storybook`、`bun run --cwd web test-storybook`）并完成 Playwright 三页走查。
- 2026-02-26: PR #94 在 CI 首轮 `Frontend (lint + Storybook)` 卡住后取消并重跑，`CI (PR)` attempt 2 与 `PR Label Gate` 均通过；review-loop 第 1 轮无 P0/P1/P2 阻塞。
- 2026-02-26: 按反馈将平滑参数调优为 `420ms` + `cubic-bezier(0.4, 0, 0.2, 1)`，并新增 Storybook `ProgressSmoothing` 自动进度演示场景。
- 2026-03-04: review-loop 第 2 轮修复：为 `queueProgressFillIndeterminate` 添加高优先级 `transition: none` 覆盖，并将 mock `/api/jobs/events` 限定在 `queue-progress-smoothing` 场景；本地再次验证 `lint/build/build-storybook/test-storybook` 全通过。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
