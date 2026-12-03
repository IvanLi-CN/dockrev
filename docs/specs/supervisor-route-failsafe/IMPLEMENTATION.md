# Dockrev `/supervisor` 路由防呆（兜底页 + API 不可吞）实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 主服务已对 supervisor API 路径返回 502 JSON、对 base 根路径返回兜底 HTML 页面，并保留配置驱动的拦截前缀；计划里程碑未勾选、未记录测试结果。
- Legacy source: `docs/plan/a2zdt:supervisor-route-failsafe/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- 已交付：`/supervisor/*` 命中主服务时不再被 SPA fallback 吞掉，返回 `502` + `supervisor_misrouted` JSON 错误。
- 已交付：base path 根路径返回兜底页面，区分 Dockrev 主服务与 supervisor，含 curl 验证示例与反代修复指引。
- 已交付：拦截前缀从 `DOCKREV_SELF_UPGRADE_URL` 提取同域 path，默认 `/supervisor/`。
- 计划里程碑仍为未勾选状态：supervisor API 非 2xx、base 根兜底页、`/supervisor/self-upgrade` 不再返回 200 的最小测试覆盖。
- 计划未记录验证命令或测试运行结果；截图资产保留在 `docs/plan/a2zdt:supervisor-route-failsafe/assets/supervisor-misroute-standalone.png`（未复制）。

## References

- `./SPEC.md`
- `docs/plan/a2zdt:supervisor-route-failsafe/PLAN.md`
