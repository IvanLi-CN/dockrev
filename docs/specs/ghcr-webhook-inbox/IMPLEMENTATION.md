# Dockrev：GHCR Repos 区域 Inbox 入口 + Webhook Delivery 记录页 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-01
- Last: 2026-03-02

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 后端新增 delivery 分页查询（types + db + route handler）。
- [x] M2: 后端 API tests 覆盖排序/分页、空列表、鉴权拒绝。
- [x] M3: 前端新增 Inbox 路由与页面，并接入新 API。
- [x] M4: Settings GHCR Repos 区域替换统计文案为 `Inbox` 按钮。
- [x] M5: web lint/build 与 API 相关测试通过。
- [x] M6: Inbox 重构为“Webhook delivery 日志”结构（汇总 + 筛选 + 搜索 + 响应状态）。

## References

- `./SPEC.md`
