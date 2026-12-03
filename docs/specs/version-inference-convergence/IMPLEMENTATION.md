# Dockrev：版本推测收敛（digest snapshot 单数据源，功能不减） 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-02-26
- Last: 2026-02-26

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: `api/mod.rs` 使用 digest snapshot 统一 stack enrich 与 refresh 触发逻辑。
- [x] M2: `snapshot_worker` 提供固定并行、任务运行态、SSE ring、overview 聚合输入与 GC 状态。
- [x] M3: `/api/version-inference/overview` 与 `/events` 迁移到 snapshot runtime，保持外部合同。
- [x] M4: 删除旧表与旧 worker 装配（`image_version_inference_snapshots` / `version_inference_worker`）。
- [x] M5: 回归测试与前端质量门槛通过。

## References

- `./SPEC.md`
