# Dockrev：Settings GHCR「解析并添加」加载反馈优化 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-02-27: 新建规格，锁定“仅解析并添加按钮”的加载反馈改造范围。
- 2026-02-27: 完成 `解析并添加` 按钮 loading 反馈改造（`ghcrResolvePending`、按钮 spinner + `解析中…`、pending 禁用 + `finally` 复位）。
- 2026-02-27: 补充 Storybook 慢响应场景 `settings-configured-resolve-slow` 与 `ResolveLoading` story，支持稳定复现交互反馈。
- 2026-02-27: 完成 reduced-motion 兼容修正并通过 `bun run lint`、`bun run build` 与 `codex review --base origin/main`（无 P0/P1 阻塞）。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
