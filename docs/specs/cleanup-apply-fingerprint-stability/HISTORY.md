# Dockrev：Cleanup apply 指纹稳定化与 stale 诊断补强 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-04-11：创建 follow-up spec，冻结 cleanup apply 指纹稳定化与 stale 诊断补强范围。
- 2026-04-11：完成后端修复与回归测试，确认 `scannedAt` 不再触发伪 stale，真实候选变化仍返回 `409 cleanup_snapshot_stale`。
- 2026-04-11：完成本地浏览器 proof 与 stale 诊断日志验证。
- 2026-04-11：新增 `scripts/verify_shared_testbox_cleanup.sh`，并在 `codex-testbox` 真实部署 Dockrev + fixture stack，验证 stack-scoped cleanup 成功删除 run-owned stopped container 与 old image；随后在保留环境中重建清理目标，并通过真实 `/cleanup` 页面完成 `清理此 stack -> 确认清理 -> job detail success` 链路复验；同日也跑通默认 auto-cleanup 与 `--keep-run` 复查模式。
- 2026-04-12：在合入 `origin/main` 的当前 HEAD 上再次跑通 shared testbox 脚本 proof（run `20260412_020135_92e219e`）与真实浏览器 stack cleanup 链路复验，确认 merged-head 仍可稳定删除 run-owned stopped container 与 old image。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
