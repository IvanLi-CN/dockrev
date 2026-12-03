# Dockrev：顶部用户信息入口弹层 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-04-04: 创建 follow-up spec，冻结顶部用户身份入口、交互与视觉证据范围。
- 2026-04-04: 完成前端实现、Storybook 覆盖与 owner-facing 视觉证据。
- 2026-04-05: 根据 review 收敛 `AUTH_REQUIRED_EVENT` 与首轮身份拉取的竞态，避免认证失败后被旧身份结果覆盖。
- 2026-04-05: 根据第二轮 review 收敛中途切换已认证身份时的 stale header 问题，并完成 review-loop 清空。
- 2026-04-05: 移除顶部身份弹层底部操作提示文案，保留原有 hover / click / Esc / 点外部关闭行为。
- 2026-04-05: 主人批准后完成 push/PR 收口，创建 PR #202、补齐 `type:patch` / `channel:stable`，并将分支更新到最新 `origin/main`。
- 2026-04-05: 根据合并前最终 review，收窄顶部身份刷新触发条件为“401 恢复”与“页面恢复可见后的按需同步”，避免每次成功 API 都补拉 `/api/settings`。
- 2026-04-05: 根据最终 merge-proof 修复 click-only 设备二次点击 trigger 无法关闭弹层的问题，保持移动端触发器可开可关。
- 2026-07-31: 移动端身份入口从页头迁入系统设置首页，以 `76px` 摘要展示；具体设置拆分为八类可路由二级页面，桌面侧栏与双栏设置保持不变。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
