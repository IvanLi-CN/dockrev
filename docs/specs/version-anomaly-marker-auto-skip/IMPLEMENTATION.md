# Dockrev：版本异常标记 + 自动路径跳过 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-02-28
- Last: 2026-03-29

## 文档更新（Docs to Update）

- `docs/specs/README.md`: 新增条目并维护状态。

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 前端新增严格 semver 降级异常判定 helper 并接入状态备注。
- [x] M2: Overview/Services/ServiceDetail 增加异常可视化与批量轻提示。
- [x] M3: 后端自动路径跳过异常候选并输出 summary。
- [x] M4: 补齐回归测试并通过验证矩阵。

## References

- `./SPEC.md`
