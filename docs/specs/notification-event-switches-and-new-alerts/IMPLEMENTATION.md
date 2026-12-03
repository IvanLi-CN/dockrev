# Dockrev：通知事件开关 + 新版本发现通知 + GHCR Webhook 异常通知 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-06
- Last: 2026-03-06

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: DB schema & migration 增加 3 个事件开关列
- [x] M2: API types & put/get notifications 扩展 events（含兼容逻辑）
- [x] M3: `job_finished` 路径接入 update 事件开关
- [x] M4: 新增 `new_version_discovered` 通知模型、渲染与发送
- [x] M5: 定时检查链路接入新版本通知触发
- [x] M6: 新增 `ghcr_webhook_anomaly` 通知模型、渲染与发送
- [x] M7: GHCR schedule audit 链路接入异常通知触发
- [x] M8: Settings 页面新增三项事件开关
- [x] M9: 中英文通知文档更新
- [x] M10: 回归验证（Rust check/test + Web build）

## 验证记录

- `cargo clippy --workspace --all-targets --all-features -- -D warnings`
- `cargo check -p dockrev-api`
- `cargo test -p dockrev-api notify::tests`
- `cd web && bun run build`

## References

- `./SPEC.md`
