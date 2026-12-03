# Dockrev：更新候选跨版本发现次数标记 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-19: 新建规格，冻结“发现次数”来自成功 `check` 历史的持久化与 UI 展示范围。
- 2026-03-19: 完成后端 discovery 历史表、历史回填、API 字段透出与前端状态/聚合预览展示。
- 2026-03-19: 补充 Storybook 证据故事与截图，作为 PR 可视完工证据来源。
- 2026-03-20: 修正计数口径为“稳定可见版本优先；未 settle 时先按可见 alias 折叠，只有完全没有可见值才回退 `candidateDigest`”，并通过 migration 自动重建历史 discovery 数据。
- 2026-03-20: 补齐 unresolved 历史的读时归一；对旧 discovery 里的 `latest`/未 settle 值，使用稳定通知记录把 digest 折叠回最终可见版本，不改变“成功 `check` 历史才是计数事件源”的前提。
- 2026-03-20: 修复大批量 unresolved 历史下的 SQLite 参数上限问题；稳定通知记录辅助查询改为分批执行，避免把 `GET /api/stacks/{id}` 放大成 500。
- 2026-03-20: 根据 fresh review proof 移除“用当前服务 snapshot 归一旧 unresolved 历史”的做法，避免在服务改仓库或 snapshot 同 digest 多 stable tags 时误改写历史计数。
- 2026-03-20: 根据后续 review fix，把 DB 层 `get_stack()` 的 discovery 次数计算也切到同一套 provenance-aware 通知归一逻辑，确保 stack consumer 不会回退成 digest-only 计数。
- 2026-03-22: 修正 unresolved alias 历史的最终口径：重复暴露同一可见 alias（如 `latest`、`15-alpine`）时先按 alias 折叠，不再因为不同 digest 把发现次数和时间线一起膨胀。
- 2026-03-22: 根据 fresh review fix，补齐 live candidate 与历史候选的同口径 alias identity，确保 `newVersionDiscoveryCount` 的 alias 折叠结果能被时间线正确复用。
- 2026-03-23: 修复版本发现时间线 `currentRunning.version` 与列表当前版本不一致的问题；时间线当前运行版本改为复用列表的当前 digest snapshot 解析语义，并在 snapshot 缺失时继续回退到持久化 `current_resolved_tag`。
- 2026-03-24: 修复 discovery 基线匹配把更早 unresolved `latest` 历史误并入当前稳定基线的问题；当前已稳定的 `currentDisplayTag/currentDigest` 不再接受浮动 alias 作为跨基线 fallback，但当前自身仍 unresolved 时继续保留 alias 历史。
- 2026-03-24: 修复列表候选、时间线 `currentCandidate` 与历史候选归一的事实源分叉；候选显示与 discovery 历史统一改为 `snapshot-first, notification-fallback`，并允许浮动 alias 场景按同一 semver core 折叠 vendor/package suffix 版本。
- 2026-03-25: 继续收紧 discovery 基线匹配；当当前服务已拥有非空 `currentDigest` 但显示层仍停留在 `latest` 这类浮动 alias 时，更早的 `currentDigest=''` unresolved alias 历史也不再允许桥接进当前 count / timeline；同时保留 digest-pinned 当前基线的 exact fallback，避免把合法的旧 digest 历史误删。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
