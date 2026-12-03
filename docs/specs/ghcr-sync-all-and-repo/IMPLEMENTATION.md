# Dockrev：GHCR 状态同步（全量 + 单仓库）与队列并发可视 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-03
- Last: 2026-03-03

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 后端新增 sync-all/sync-repo API 与 job type。
- [x] M2: 后端实现全量/单仓库任务去重与并发限制。
- [x] M3: 维护页新增全量/单仓库同步按钮与任务态联动。
- [x] M4: 队列页面与任务展示接入新 job type。
- [x] M5: API 文档、mock 与后端测试补齐。

## References

- `./SPEC.md`
