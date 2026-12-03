# Dockrev 三态主题偏好与响应式入口 实现状态

> 当前有效规范仍以 `./SPEC.md` 为准；这里记录实现覆盖、交付进度与 rollout 相关事实，避免这些细节散落到 PR / Git 历史里。

## Current Status

- Lifecycle: active
- Successor: -
- Implementation: 持续演进；当前覆盖见下方记录。
- Catalog note: fast-track；桌面侧栏、移动设置区、系统同步和 Storybook 证据在同一 PR 收敛

## Coverage / rollout summary

- 主题控制器已提供 `system | light | dark` 偏好、系统解析、storage/media 同步、同页订阅、根节点元数据和显式值迁移。
- `ThemePreferenceControl` 已接入 AppShell：桌面折叠图标、桌面展开滑块、移动设置路由图标；Radix ContextMenu 提供直接 radio 选择。
- 解析主题切换使用浏览器原生根视图快照执行全视口圆形揭示；圆心取触发控件中心，终点半径精确计算到视口最远角。目标主题快照以对称非线性缓入缓出曲线在 `900ms` 内覆盖旧主题快照，完整覆盖后浏览器才结束过渡生命周期；reduced-motion 或不支持 View Transition 的环境直接应用最终状态。
- 主题存储与现有 Supervisor 同源合同兼容：缺失 key 表示 system，显式 light/dark 保持原值。
- 视觉证据目标源为 ui_demo（页面/AppShell）与 Storybook docs（可复用主题控件）。

## Validation

- `bun test`：168 项通过。
- `bun run build`：通过。
- `bun run lint`：通过，保留仓库已有 2 条 TanStack Virtual 编译跳过 warning。
- `bun run build-storybook`：通过。
- `DOCKREV_TEST_STORYBOOK_SMOKE_ONLY=1 bun run test-storybook`：332 个故事与交互 smoke 通过。
- `bun run test-storybook`：故事 smoke 通过；既有 queue 深链交互在等待 `#/queue/job-ui-*` 时超时，与主题控件改动无关。
- `cargo test -p dockrev-supervisor`：58 项通过。
- Impeccable detector：无阻断项。

## Remaining Gaps

- 无；PR 仍需按 fast-track 完成远端 CI/review 收敛，但本地实现与证据已闭环。

## Related Changes

- None

## 验收清单（Acceptance checklist）

- [x] 核心路径的长期行为已被明确描述。
- [x] 关键边界/错误场景已被覆盖。
- [x] 涉及的接口/契约已写清楚或明确为 `None`。
- [x] 相关验收条件已经可以用于实现与 review 对齐。

## Related PRs

- None

## References

- `./SPEC.md`
- `./HISTORY.md`
