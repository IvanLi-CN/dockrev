# Dev/CI：Bun 迁移（替代 npm） 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 已完成 npm→Bun 迁移：Bun 锁文件、本地开发/hooks、CI（`setup-bun@v2` + `--frozen-lockfile`）与 Docker builder 全部改为 Bun 口径；`test-storybook` 在 Bun runtime 下不兼容，最终以 Playwright 驱动的 Storybook smoke 测试满足“不依赖 node”。
- Legacy source: `docs/plan/0011:bun-migration/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1：生成并提交 Bun 锁文件（`bun.lock` / `web/bun.lock`），并保留 `package-lock.json` / `web/package-lock.json`（待验收后移除）。
- M2：本地开发与 hooks 迁移到 Bun（README + lefthook + scripts），确保不依赖 node。
- M3：CI 与 Docker 构建迁移到 Bun（setup-bun + `bun install --frozen-lockfile` + `bunx`），并验证前端/Storybook 相关 job 稳定。
- M4：Upgrade plan 实际触发一次：`test-storybook` 在 Bun runtime 下报 `The superclass is not a constructor`（2026-01-24），改为 Playwright 驱动的 Storybook smoke 测试；不引入与目标无关的重构。
- 迁移后 `web` 的 lint/build/storybook build/test 覆盖保持不变。
- 工具链策略：`oven-sh/setup-bun@v2` + `bun-version: latest`（“始终最新”），以 CI 持续发现上游兼容性回归。

## References

- `./SPEC.md`
- `docs/plan/0011:bun-migration/PLAN.md`
