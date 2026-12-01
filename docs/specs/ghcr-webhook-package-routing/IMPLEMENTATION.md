# Dockrev：GHCR Webhook package 目标解析 实现状态

> 当前有效规范仍以 `./SPEC.md` 为准；这里记录实现覆盖、交付进度与 rollout 相关事实，避免这些细节散落到 PR / Git 历史里。

## Current Status

- Implementation: 未开始
- Lifecycle: active
- Catalog note: package identity primary; repository identity fallback only when package identity is unavailable.

## Implementation Coverage

- Requirement coverage: 全部 `REQ-GHWR-*` 待实现；预计修改 `crates/dockrev-api/src/api/github_packages.rs` 的 webhook 路由、`crates/dockrev-api/src/api/github_packages/target_resolution.rs` 的身份构造与匹配、`crates/dockrev-api/src/api/tests/suite_11.rs` 的 webhook 集成测试。
- Verification commands: `cargo test -p dockrev-api api::tests -- --nocapture`；新增用例按 `VER-GHWR-*` 覆盖 package/repository/non-container/zero-match/dedupe 场景。
- Rollout facts: 无需 feature flag、历史 delivery 回放或部署后强制全量 check；下一次 webhook 或定时 check 自然收敛。2026-12-01 的 token-ne 事件仅作为动机背景，不进入运行数据迁移。

## Coverage / rollout summary

- 当前尚未记录额外 rollout 事实；实现完成后在此补充实际命令、测试结果与发布状态。

## Remaining Gaps

- 全部需求尚未实现。

## Related Changes

- None

## References

- `./SPEC.md`
- `./HISTORY.md`
