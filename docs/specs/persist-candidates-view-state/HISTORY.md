# Dockrev Web：记住更新候选页视图状态 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 持久化范围限定为浏览器本地（`localStorage`），不做后端存储与跨设备同步，避免引入账号级状态契约。
- 折叠状态按筛选标签分 key 保存，避免不同标签之间互相污染；读取时忽略已不存在的 stack，以数据变化优先。
- 需要选定稳定的 stack 标识（如 stack id/slug）；对重名/空值明确 fallback。
- 避免 `localStorage` 写入过于频繁，必要时去抖或仅在交互时写入。
- 计划当时未引入稳定的单元测试入口，因此以现有 CI + lint/build + manual 作为最小验证；后续若引入测试入口再补 URL→初始标签与按标签隔离读写的覆盖。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
