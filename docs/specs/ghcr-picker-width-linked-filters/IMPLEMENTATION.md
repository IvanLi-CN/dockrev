# Dockrev：GHCR 添加 Repo 弹窗加宽 + 镜像/部署筛选 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-19
- Last: 2026-03-19

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 补齐 spec 与 README 索引，冻结 API 字段与筛选口径。
- [x] M2: 后端 resolve 新增 `ghcrLinked / deployed` 元数据与测试。
- [x] M3: 前端新增范围筛选、元数据展示与宽屏布局调整。
- [x] M4: mock / Storybook / lint / build / review-loop 收敛完成。

## References

- `./SPEC.md`
