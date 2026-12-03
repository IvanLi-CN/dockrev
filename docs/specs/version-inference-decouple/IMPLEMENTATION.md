# Dockrev：版本推测采集解耦 + 缓存门控 + 前端就绪等待 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已实现（本地已验证）
- Lifecycle: active
- Successor: -
- Implementation: 持续演进；当前覆盖见下方记录。
- Created: 2026-02-24
- Last: 2026-02-24

## 实现前置条件（Definition of Ready / Preconditions）

- 触发条件与 pending 语义已冻结。
- 对外 API 字段命名与兼容性策略已冻结。
- 前端等待范围锁定为“版本区”。

## 文档更新（Docs to Update）

- `docs/specs/README.md`
- `docs/specs/version-inference-decouple/SPEC.md`

## 计划资产（Plan assets）

- None

## 资产晋升（Asset promotion）

- None

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 新增版本推测 worker 与镜像级缓存表。
- [x] M2: check/runtime-scan 主链路移除版本推测实时采集并接入门控 enqueue。
- [x] M3: 新增 force API 与 `services[].versionInference` 字段。
- [x] M4: 前端版本区 pending/ready 展示 + 气泡强制刷新按钮 + 自动轮询。
- [x] M5: 测试验证通过，快车道推进到 PR + checks + review-loop 收敛。

## References

- `./SPEC.md`
