# Dockrev：GitHub Pages 合并发布文档站与 Storybook 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-07
- Last: 2026-03-07

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 新建 spec，冻结单站点 `/storybook/` 入口与并行构建口径。
- [x] M2: docs 顶栏、默认/中/英文首页与 `storybook.html` redirect 页面完成落地。
- [x] M3: 新增 Pages 组装脚本并改造 workflow 为并行构建 + 汇总后部署。
- [x] M4: 完成本地验证与 spec sync，确保组合站点与共享 public 资源在 `/storybook/` 子路径下可访问。

## References

- `./SPEC.md`
