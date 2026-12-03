# Dockrev Web：版本号链接指向 GitHub Release 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 决策动机：运维排障时更常需要 release notes / assets，而不是源码树，因此版本号链接从 `/tree/<ref>` 改为 `/releases/tag/<ref>`。
- 明确不做后端 `/api/version` 行为调整，也不改动发布流程/CI 口径，保持变更面最小。
- 对非标准 tag（含空格/特殊字符）采用“按返回值直连、不做额外纠错”的策略，避免引入 tag 规范化逻辑；代价是此类 tag 的链接可能不可用。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
