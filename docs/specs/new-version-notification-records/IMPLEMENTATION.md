# Dockrev：新版本通知记录表去重 + 通知内版本号展示 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-09
- Last: 2026-03-09

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: DB schema + migration 增加 `new_version_notifications` 与索引
- [x] M2: DB helper 落地 reserve / finalize / reconcile
- [x] M3: check 持久化与新版本通知链路接入去重记录表
- [x] M4: `new_version_discovered` payload / render 增加 display tag 与版本展示
- [x] M5: DB/notify/API 回归测试补齐
- [x] M6: 中英文通知文档更新 + spec-sync
- [x] M7: 快车道验证、review-loop、PR 收敛

## 验证记录

- `cargo test -p dockrev-api webhook_notifications_filter_to_matched_service_ids -- --nocapture`
- `cargo test -p dockrev-api stale_new_version_notifications_are_skipped_when_candidate_was_cleared -- --nocapture`
- `cargo test -p dockrev-api runtime_fallback_keeps_sent_notification_active_until_authoritative_clear -- --nocapture`
- `cargo test -p dockrev-api settle_fallback_keeps_same_digest_deduped_until_authoritative_clear -- --nocapture`
- `cargo test -p dockrev-api transient_runtime_unknown_does_not_reopen_same_digest_notification -- --nocapture`
- `cargo test -p dockrev-api sync_stack_from_compose_keeps_active_rows_for_unchanged_services -- --nocapture`
- `cargo test -p dockrev-api new_version_notification -- --nocapture`
- `cargo test -p dockrev-api notify -- --nocapture`
- `cargo test -p dockrev-api`
- `bun install --cwd docs-site`
- `bun run docs:build`

## References

- `./SPEC.md`
