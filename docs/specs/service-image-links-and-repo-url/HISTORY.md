# Dockrev：服务镜像外链与代码仓库字段 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-22：创建规格，锁定 `repoUrl` 字段语义、推断顺序、registry 链接规则与详情页交互边界。
- 2026-03-22：完成实现与验证，补齐 `repoUrl` 持久化、repo-link inference API、列表/详情 icon 外链、Storybook 交互回归，以及 review-loop 收敛修复。
- 2026-03-23：补齐概览页更新候选主表与单服务 apply 确认弹窗中的镜像外链展示，消除 `OverviewPage` 与共享 image-link 组件的分叉。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
