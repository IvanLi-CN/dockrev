# 公开可见性由 Compose 标签显式声明

## Status

Accepted for implementation.

## Context

公开导航页需要逐服务决定是否公开。现有 `homepage.group/name/icon/href/description` 已经来自 Compose 标签，并在发现同步时写入服务的首页元数据。最初提议在管理控制台新增“公开导航”设置页，用复选框配置可见性；需求方明确拒绝新增额外界面，并要求不依赖当前不存在的配置方案。

同时此前已确定：公开必须显式声明，服务默认不出现在公开页，避免升级后自动暴露已有服务的名称、描述和 URL。

## Decision

1. 公开可见性只由服务 Compose 定义中的 `homepage.public` 标签配置。仅当值为 `true` 时公开；缺失、空值、`false` 或其他非法值一律不公开。
2. 该标签与现有 `homepage.*` 标签一起由发现流程解析并持久化；修改后需要重新发现才生效。不新增服务端写接口。
3. 不新增管理配置页面、复选框列表或任何其他可见性配置界面。
4. 公开可见性独立于控制台可见性；归档、缺失或 `homepage.href` 无效的服务即使标签为 `true` 也不进入公开页。

## Considered Options

- **设置页复选框或服务详情开关**：拒绝。需求方禁止新增额外界面，且当前产品没有可复用的公开可见性配置面。
- **只提供数据库列与服务端写 API，由运维用 curl/IaC 配置**：拒绝。会把公开配置从 Compose 元数据中拆出去，制造第二个不一致的配置来源。
- **`homepage.hidden=true`、默认公开的 opt-out**：拒绝。升级后会立即公开所有已有服务，违背“公开必须显式声明”和最小暴露原则。

## Consequences

- 公开可见性随 Compose 文件进入版本控制，适合 GitOps；代价是修改后必须经过一次发现同步。
- 未显式配置的服务永远不进入公开页；在首次配置前，公开页会呈现真实的空态。
- Compose 是公开可见性的唯一配置来源；Dockrev 不提供任何界面或 API 来覆盖该标签。

## References

- [需求合同](../specs/public-navigation-page/SPEC.md)
- [ADR 0025: 认证方案必须显式声明，且每次只启用一种](./0025-explicit-auth-scheme.md)
- [ADR 0026: 公开导航页独立于管理控制台](./0026-public-navigation-page.md)
