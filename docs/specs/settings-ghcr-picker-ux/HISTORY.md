# Dockrev：GHCR 仓库选择器可用性增强（排序 / 搜索 / 筛选 / 拖动批量切换） 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-02-27: 新建规格，冻结“GHCR 仓库选择弹窗排序/搜索/筛选/拖动批量切换”需求与验收口径。
- 2026-02-27: 后端 `resolve` 响应新增 `visibility/lastActivityAt`，owner 解析返回公开私有与活动时间，repo 直输返回 `unknown/null`。
- 2026-02-27: 前端 GHCR 仓库选择弹窗新增搜索、双筛选、默认活动排序与名称排序切换。
- 2026-02-27: 开关列支持 Pointer 拖动批量切换（双向刷选），并补充 mock/Storybook 场景。
- 2026-02-27: 通过 `cargo test -p dockrev-api github_packages_resolve_`、`web/bun run lint` 与 `web/bun run build`。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
