# Dockrev：GHCR Webhook package 目标解析 实现状态

> 当前有效规范仍以 `./SPEC.md` 为准；这里记录实现覆盖、交付进度与 rollout 相关事实，避免这些细节散落到 PR / Git 历史里。

## Current Status

- Lifecycle: active
- Successor: -
- Implementation: 持续演进；当前覆盖见下方记录。
- Catalog note: package identity primary; backend routing and webhook regression tests complete; runtime rollout pending.

## Implementation Coverage

- Requirement coverage: `REQ-GHWR-001`–`REQ-GHWR-008` 由 `crates/dockrev-api/src/api/github_packages.rs` 的 webhook 路由、`crates/dockrev-api/src/api/github_packages/target_resolution.rs` 的 package identity 分类与审计字段实现；`VER-GHWR-001`–`VER-GHWR-010` 由 `crates/dockrev-api/src/api/tests/suite_11.rs` 覆盖。
- Verification commands: `cargo test -p dockrev-api webhook_ -- --nocapture`（59 passed）；`cargo clippy -p dockrev-api --all-targets -- -D warnings`；`cargo fmt --all -- --check`。新增测试覆盖双服务精确匹配、repository-owner namespace fallback，以及 reused job 的 routing key 清理。
- Rollout facts: 无需 feature flag、历史 delivery 回放或部署后强制全量 check；下一次 webhook 或定时 check 自然收敛。2026-12-01 的 token-ne 事件仅作为动机背景，不进入运行数据迁移。

## Coverage / rollout summary

- 当前实现已通过 backend webhook 回归测试；尚未部署到运行实例，也没有历史 delivery 回放。

## Remaining Gaps

- 本主题无已知实现缺口；运行实例 rollout 与真实 GHCR delivery 观测仍待发布后进行。

## Related Changes

- PR #468: spec contract and package-identity routing implementation with webhook regression tests.

## References

- `./SPEC.md`
- `./HISTORY.md`
