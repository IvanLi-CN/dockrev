# Dockrev：更新按钮跨路由返回后保留运行态 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: fast-track（follow-up to `update-action-button-spin`：AppShell 级共享 tracker + browser back 回归 + storybook tests 通过）

## 里程碑

- [x] M1: 共享 tracker provider 落到 AppShell 层。
- [x] M2: 三个页面改为消费共享 tracker，跨路由保持 spinner。
- [x] M3: Storybook 交互回归覆盖“进入 job detail 后浏览器返回，spinner 仍存在”。

## Related

- Related: `update-action-button-spin`

## References

- `./SPEC.md`
