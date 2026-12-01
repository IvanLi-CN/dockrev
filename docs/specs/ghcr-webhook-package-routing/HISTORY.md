# Dockrev：GHCR Webhook package 目标解析 主题历史

> 这里记录主题局部生命周期、替换、兼容性与必要背景；完整 ADR 取舍保留在 `docs/adr/`。单次任务流水账不放这里，规范正文仍以 `./SPEC.md` 为准。

## Lifecycle / Compatibility

- 2026-12-01：新建本主题。GHCR webhook 原先把 GitHub 仓库名直接当作 GHCR 镜像仓库名做精确匹配；当 GitHub 仓库为 `IvanLi-CN/token-ne`、镜像为 `ghcr.io/ivanli-cn/token-ne-api` 时产生 `no_managed_service_match`，投递只能回退 discovery，服务要等定时 check 才能看到新 digest。
- 兼容性：保留 GHCR repository identity 匹配，仅在 package identity 不可用时使用；package identity 为零命中时不再回退 repository identity，而是明确使用 `package_no_service_match` 的 discovery fallback。
- 不引入 alias 表或 GHCR 维护页配置；package identity 来自 webhook payload，不依赖额外人工映射。

## Replacements / Background

- 本主题取代 `../z3mw5-ghcr-webhook-service-check/SPEC.md` 中的目标解析规则和 discovery fallback 触发条件；z3mw5 继续拥有 check-first、job 去重/复用与 webhook 通知契约。
- 未记录 ADR：该决定可逆，Spec 与 HISTORY 足以保留取舍背景。

## Related Changes

- PR #468: spec contract and package-identity routing implementation with webhook regression tests.

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
- `../z3mw5-ghcr-webhook-service-check/SPEC.md`
