# Dev/CI：Bun 迁移（替代 npm） 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 迁移范围冻结为“包管理器 + 运行时均使用 Bun”，不只替换 `npm run`：否则仍要求系统安装 node，无法满足团队要求。
- 锁文件选文本格式 `bun.lock`（可由 `package-lock.json` 自动迁移），并在 CI 使用 frozen lockfile：可复现性与 diff 可读性优先。
- CI 的 Bun 安装方式与版本策略冻结为 `oven-sh/setup-bun@v2` + `bun-version: latest`：与“始终最新”策略一致，代价是上游变更可能引入兼容性回归，因此以 CI 持续发现、以 Upgrade plan 作为修复路径。
- Upgrade plan 的原则是“仅在 Bun runtime 下无法通过现有 CI/本地脚本时才升级，一旦确认不兼容则升级/替换即为必须”：避免以迁移为名做无关依赖升级与重构。
- 升级优先级从低风险到高风险：Playwright → Storybook → Vite → TypeScript/ESLint（仅在无法运行时）。
- 已知约束与后果：
  - 每次升级都必须在 Change log 记录原因、范围与验证项，保持审计可追溯。
  - 升级不得破坏命令契约与 `no-default-ports` 的端口策略。
- 实际执行结果（2026-01-24）：`test-storybook` 在 Bun runtime 下不兼容（`The superclass is not a constructor`），按 Upgrade plan 改为 Playwright 驱动的 Storybook smoke 测试；这是为达成“不依赖 node”而做的必要替换，而非新增测试框架。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
