# Dockrev：Forward Auth 透明透传边界修补 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-08
- Last: 2026-03-08
- Notes: fast-track（follow-up to `forward-auth-project-authz-and-deploy-docs`；修正 PR #146 的网关拦截口径；PR #149）

## 里程碑（Milestones / checklist）

- [x] M1: 回收 API 的 auth-only deploy-check 回退，恢复受保护边界。
- [x] M2: 收紧 supervisor `/health` / `/version` 到同一内部授权模型，并保持 `/supervisor` / `/supervisor/` 兼容。
- [x] M3: 删除前端全局 401 跳转，改为当前受保护模块原位显示统一鉴权诊断。
- [x] M4: 重写 Traefik + Authelia 示例、README 与 docs-site 文档，统一成透明身份透传口径。
- [x] M5: 通过 Rust/Web 验证、shared-testbox 验证、浏览器验证，并完成快车道 PR 收敛。

## References

- `./SPEC.md`
