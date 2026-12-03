# Dockrev：Release Publication 对齐 latest 与 publication ledger 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-28
- Last: 2026-03-28

## 文档更新（Docs to Update）

- `README.md`: 更新 `latest` 定义与 publication ledger 行为。
- `docs/specs/README.md`: 新增本 spec 索引，并注明它是当前 release publication 语义来源。

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 新增 publication ledger schema / CLI，并将 `latest` 判定切换到已发布 stable。
- [x] M2: `Release` workflow 在镜像 push 后写入 publication ledger。
- [x] M3: 回归测试、README 与 specs index 同步完成。
- [x] M4: source-PR release comment 子合同已废止，successful publication 改由 release-owning agent 报告给 owner。

## References

- `./SPEC.md`
