# Dockrev：GHCR Webhook 命中服务检查优先，零命中回退 Discovery 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-07
- Last: 2026-12-01

## 实现前置条件（Definition of Ready / Preconditions）

- GHCR webhook 现有签名校验、delivery 去重与 repo 选择逻辑保持可用。
- check / discovery job 现有状态机无需新增状态值。
- `new_version_discovered` 现有 schema 与渠道渲染保持兼容，仅扩展触发来源。

## 文档更新（Docs to Update）

- `docs/specs/README.md`: 新增规格索引并同步状态
- `docs-site/docs/zh/integrations.md`: webhook 行为说明从 discovery-only 改为 check-first + fallback discovery
- `docs-site/docs/en/integrations.md`: same as above
- `docs-site/docs/notifications.md` / `docs-site/docs/en/notifications.md`: 说明 webhook reason 的 check 也会触发新版本通知

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: webhook receiver 支持 repo -> service 精确匹配与 service check 入队
- [x] M2: webhook 路径支持 service check / discovery fallback 的 job 复用与审计字段
- [x] M3: check 完成后对 `schedule` + `webhook` reason 统一触发新版本通知，排除 `ui`
- [x] M4: 补齐 webhook / notify / reuse 回归测试
- [x] M5: spec-sync、文档更新与快车道验证收敛

## References

- `./SPEC.md`
