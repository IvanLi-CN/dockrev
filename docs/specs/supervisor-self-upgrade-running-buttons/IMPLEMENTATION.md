# Dockrev：Supervisor 自升级按钮运行态修复（dry-run/apply disable + spin） 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-03
- Last: 2026-03-03

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: `GET /supervisor/self-upgrade` 新增可选 `request` 字段并保持兼容序列化。
- [x] M2: `/supervisor/` 页面 dry/apply 按钮接入 running 禁用与 mode 定向 spinner。
- [x] M3: 增加 `app.rs` 回归测试覆盖响应字段与 UI 关键片段。
- [x] M4: 同步中英文 API 参考文档。

## References

- `./SPEC.md`
