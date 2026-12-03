# Dockrev：服务树上下文快捷操作 实现状态

## Current Status

- Lifecycle: active
- Successor: -
- Implementation: 持续演进；当前覆盖见下方记录。
- Catalog note: fast-track（服务树上下文菜单 + Stack lifecycle queue）

## Coverage / rollout summary

- `stack_lifecycle` 已接入 HTTP、Compose runner、队列审计、任务目标持久化与双向冲突锁。
- 服务树已接入 shadcn/Radix ContextMenu、实时状态、直接提交、禁用原因、Supervisor 例外和 Toast 任务入口。
- Stack 详情页已复用服务详情生命周期控件：桌面 split action、移动 Stack 操作菜单、状态轮询、活动 Job 入口与结算刷新均已接入。
- Stack 详情与 Stack 右键的启动直接提交，停止/重启使用 Stack 名称和受影响服务数确认；Service 右键继续直接提交。
- Compose capability 统一探测 V2 plugin/standalone 版本；生命周期写操作和后台任务在执行前拒绝 V1/失败版本，返回 `compose_v2_required`。
- Stack/服务运行态读取先校验配置服务定义，合法配置下空 `ps -a` 返回 `stopped`，查询失败保持 `unknown`。
- mock API 已覆盖 Stack running/stopped/partial/unknown/active 场景；Stack 页面与服务树 Storybook 已覆盖动作发现、确认取消/提交和移动菜单。
- Web 构建、demo 构建、Storybook 构建与 321 个交互故事测试通过；lint 仅保留既有 TanStack Virtual React Compiler 警告。
- 最终验证覆盖 Compose V2 plugin/standalone、V1 拒绝、空容器 `stopped` 判定和生命周期写入口门禁。
- 生命周期入口在状态查询前确认 Compose V2；更新 Apply 在共享 enqueue 边界覆盖 Webhook 与自动策略，DryRun 不受写门禁影响。
- App 级 deploy-check 失败/通过 mock 场景与 required core 非 PASS 回归已加入，Storybook smoke 当前覆盖 323 个故事。
- Apply enqueue 在 Compose V2 门禁前保留服务目标 404 与操作冲突 409 的既有错误优先级。

## Remaining Gaps

- mock-only Storybook canvas 桌面与 `393x852` 移动视觉证据已落盘到 `assets/stack-lifecycle-desktop.png` 与 `assets/stack-lifecycle-mobile.png`，并生成不可变聊天快照；Impeccable detector 与 spec drift check 已通过。
- 本地实现已达到功能验证门槛；生产 101 仅执行只读复现，未执行远端服务变更。

## Related PRs

- None

## References

- `./SPEC.md`
- `./HISTORY.md`
- `./contracts/http-api.md`
