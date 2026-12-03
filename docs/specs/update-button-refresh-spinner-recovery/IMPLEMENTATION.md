# Dockrev：更新按钮整页刷新后恢复运行态 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: fast-track（provider hydration + hydration regression tests + storybook visual evidence）

## 里程碑

- [x] M1: `updateActionTracking` 新增 provider 级 hydration 和“同 target 取最新活跃 job”逻辑。
- [x] M2: Overview / Services / ServiceDetail 保持既有消费方式，并能由 hydrated active job 驱动 spinner 与跳转行为。
- [x] M3: 补齐单测，覆盖 hydration 过滤与同 target 去重。
- [x] M4: Storybook 场景与交互回归覆盖三个页面的首屏 spinner 恢复。
- [x] M5: 写入 owner-facing `## Visual Evidence`。

## Related

- Related: `update-action-button-spin`, `update-button-route-return-spin`

## References

- `./SPEC.md`
