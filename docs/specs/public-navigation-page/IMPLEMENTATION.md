# 公开导航页 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里记录实现覆盖、交付进度与 rollout 相关事实。

## Current Status

- Implementation: 未开始
- Lifecycle: active
- Catalog note: 未实现；需求合同已冻结（公开导航页、`/overview` 迁移、Compose 标签显式公开）。

## Implementation Coverage

- Requirement coverage: 尚无实现；全部 `REQ-PNP-*` 待落地。
- Verification commands: 尚未记录；实现后在此补充后端、前端与 UI 验证命令。
- Rollout facts: 尚未部署；现有 `/` 书签在实现后将进入公开导航页，管理员需通过账号区进入 `/overview`。

## Coverage / rollout summary

- 当前尚未开始实现，无 rollout 事实。

## Remaining Gaps

- `REQ-PNP-001`：`/` 公开导航页、`/overview` 路由迁移、无鉴权重定向与控制台链接更新。
- `REQ-PNP-002`：公开条目过滤、字段边界、分类与空态。
- `REQ-PNP-003`：`homepage.public` 标签解析、发现同步与无额外界面约束。
- `REQ-PNP-004`：公开状态映射、刷新节奏与不可观测降级。
- `REQ-PNP-005`：账号区与认证方案矩阵。
- `REQ-PNP-006`：公开页命令面板能力矩阵。
- `REQ-PNP-007`：公开页主题切换复用全局偏好。
- `REQ-PNP-008`：匿名读取接口、图标代理与其余 API 鉴权边界。

## Related Changes

- None

## References

- `./SPEC.md`
- `./HISTORY.md`
