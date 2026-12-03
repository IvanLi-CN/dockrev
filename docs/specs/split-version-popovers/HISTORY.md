# Dockrev Web：当前/候选版本气泡拆分 + 移除原生 tooltip 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 拆分两个气泡而不是在一个气泡里分段：当前与候选的排查问题不同，共享气泡会掩盖「当前版本为何是 `?`」。
- 直接移除 `title` 而不是调整其内容：原生 tooltip 无法控制层叠与样式，遮挡阅读的问题不可控。
- 当前版本气泡补 digest→tags 完整列表：候选集合可能被截断/过滤，无法用于校验推测版本是否正确。
- 字段缺失时明确展示「未知/缺失」：当前版本气泡依赖服务端 digest / resolvedTag，静默留空会误导判断。
- 明确不改后端推测逻辑：本次只改善可观测性，推测规则由既有的版本推测契约维护。
- 明确不动 ServiceDetail banner：留给后续 `version-popover-debug-bubbles` 处理，避免单 PR 扩大范围。
- 同系列后续：`version-popover-polish` 把 digest tags 改为完整列表 + 过滤/复制，`version-popover-list-toggle` 再把默认展示改为折叠（待实现）。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
