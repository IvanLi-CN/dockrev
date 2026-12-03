# Dockrev：Forward Auth 透明透传边界修补 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-08: 完成 PR #149 收口：补齐 `type:patch` / `channel:stable` label，GitHub checks 全部明确，规格状态收束为已完成。
- 2026-03-08: 完成 API / Supervisor 受保护边界回收、前端原位 401 诊断、Traefik + Authelia 透明透传示例重写，以及本地 + shared-testbox + 浏览器验证。
- 2026-03-08: 新建 follow-up spec，冻结 Forward Auth 透明透传修补边界，专门修正 PR #146 引入的网关访问控制口径。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
