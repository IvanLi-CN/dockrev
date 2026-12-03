# Dockrev：新版本通知事件驱动收敛 + 显式版本结果兜底 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-12
- Last: 2026-03-12
- Notes: fast-track

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 为 snapshot worker 增加进程内终态事件等待原语，并覆盖订阅竞态场景
- [x] M2: 重写 `new_version_discovered` settle 流程为事件驱动 barrier + 10s fallback timeout
- [x] M3: 抽出共享 OCI version 规整 helper，并为通知链路加入 explicit version fallback
- [x] M4: 补齐后端回归测试，覆盖事件驱动、cached snapshot、timeout fallback、explicit version fallback 与 suppress 语义
- [x] M5: 同步通知文档与 spec 索引，完成 fast-track 验证与交付记录

## 验证记录

- `cargo test -p dockrev-api schedule_new_version_notification_waits_for_version_inference_settle -- --nocapture`
- `cargo test -p dockrev-api schedule_new_version_notification_uses_cached_snapshot_without_waiting_for_in_flight_task -- --nocapture`
- `cargo test -p dockrev-api schedule_new_version_notification_falls_back_to_oci_explicit_version_when_snapshot_tags_stay_latest -- --nocapture`
- `cargo test -p dockrev-api notify -- --nocapture`
- `cargo test -p dockrev-api`
- `cargo test -p dockrev-common`
- `cargo test -p dockrev-supervisor`

## References

- `./SPEC.md`
