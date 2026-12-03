# Dockrev Web：版本号链接指向 GitHub Release 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 版本号链接已从 repo tree 改为 release tag，aria-label / title 同步更新，PR #69 合入。
- Legacy source: `docs/plan/fc8ua:version-link-to-release/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- 版本号链接生成逻辑改为 `https://github.com/IvanLi-CN/dockrev/releases/tag/<version>`。
- 版本号链接的 aria-label / title 文案更新为指向 Release。
- 请求失败/无版本值时保持占位符 `-`，不影响 UI 其他功能。
- 里程碑全部完成：链接目标切换、文案更新、本地 web lint + build 验证。
- 验证：`cd web && bun install --frozen-lockfile`、`bun run lint`、`bun run build`（计划记录为本地通过）。
- Notes: PR #69（2026-02-18）。

## References

- `./SPEC.md`
- `docs/plan/fc8ua:version-link-to-release/PLAN.md`
