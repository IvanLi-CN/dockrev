# Dockrev：新版本通知等待解析收敛 + 单服务正文瘦身 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-09
- Last: 2026-03-09
- Notes: fast-track, PR #159

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 新增发送前 settle helper，与 snapshot worker/digest snapshot 对齐版本重算逻辑
- [x] M2: 接入 check 完成后的等待门禁，保持 job 终态与 dedupe 链路不回归
- [x] M3: 重写单服务 Telegram/Email/Web Push 文案并保留多服务聚合语义
- [x] M4: 更新中英文通知文档与 spec 索引
- [x] M5: 补齐 notify/API 回归测试与验证记录

## 验证记录

- `cargo test -p dockrev-api notify::tests -- --nocapture`
- `cargo test -p dockrev-api new_version_notification -- --nocapture`
- `bun run --cwd docs-site build`

## References

- `./SPEC.md`
