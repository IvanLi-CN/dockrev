# Dockrev Web：记住更新候选页视图状态 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 已完成标签 URL 化与按标签隔离的 stack 折叠持久化，PR #59 合入。
- Legacy source: `docs/plan/43fyu:persist-candidates-view-state/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1：筛选标签写入 URL，初始加载与 `popstate`（back/forward）均按 URL 恢复。
- M2：stack 展开/折叠状态写入 `localStorage`，key 前缀包含筛选标签，按标签隔离；数据加载后应用持久化状态并忽略已不存在的 stack。
- M3：最小验证（现有 CI + lint/build + manual）完成。
- 非法/缺失 URL 参数回退默认筛选，不报错。
- Notes: PR #59（2026-02-06）。

## References

- `./SPEC.md`
- `docs/plan/43fyu:persist-candidates-view-state/PLAN.md`
