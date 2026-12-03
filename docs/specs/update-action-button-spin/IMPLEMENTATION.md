# Dockrev：执行更新按钮绑定任务运行态（Spin） 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-02
- Last: 2026-03-02

## 实现前置条件（Definition of Ready / Preconditions）

- 目标按钮范围（all/stack/service）已锁定。
- 活跃态口径（queued/running）已锁定。
- 不改后端 API 的约束已锁定。

## 文档更新（Docs to Update）

- `docs/specs/README.md`：新增本规格索引行并记录状态。

## 计划资产（Plan assets）

- Directory: `docs/specs/update-action-button-spin/assets/`

## 资产晋升（Asset promotion）

- None

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 新增 update 按钮任务态跟踪模块（目标 key + 提交态 + 运行态轮询）。
- [x] M2: `Button` 组件支持 loading spinner 与 `aria-busy`。
- [x] M3: Overview/Services/ServiceDetail 三页 apply 按钮接入目标级 loading。
- [x] M4: Storybook 回归覆盖“仅目标按钮 loading + 终态恢复”。

## References

- `./SPEC.md`
