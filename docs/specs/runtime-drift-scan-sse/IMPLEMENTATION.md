# Dockrev: 运行态版本漂移自动发现（runtime diff scan + SSE） 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Implementation: 已交付；运行态 digest 对账、moving tag 兜底与只读页面不触发扫描均已落地并有定向测试覆盖。
- Legacy source: `docs/plan/8xt2t:runtime-drift-scan-sse/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- Backend:
  - `runtime_scan` job type and `/api/runtime-scans` trigger path.
  - Scope-aware runtime scan for all stacks, one stack, or one service.
  - Docker Compose project/service label lookup with container `.Image` and started-at collection.
  - Runtime digest reconciliation through the same check/candidate calculation path used by manual checks.
  - Moving-tag hardening: if repo-matched `RepoDigests` are unavailable for the running image, the container image ID is persisted as the runtime truth source instead of falling back to the host-local `repo:tag` pointer.
- Web/API:
  - Runtime scan job events remain surfaced through existing job/SSE paths.
  - Read-only UI surfaces no longer enqueue runtime scans on page-open; runtime reconciliation stays on scheduled/background scans plus explicit operator-triggered jobs.
  - No external response shape changes.

## Verification

- Targeted runtime scan tests cover drift update, check/runtime inference parity, no-drift registry call avoidance, and shared moving tag image-ID fallback.

## References

- `./SPEC.md`
- `./HISTORY.md`
- `docs/plan/8xt2t:runtime-drift-scan-sse/PLAN.md`
