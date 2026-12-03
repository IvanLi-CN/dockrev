# Dockrev：Forward Auth 项目鉴权 + 部署文档补齐 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-07
- Last: 2026-03-08
- Notes: fast-track（review-loop 已收敛；鉴权边界 + 部署文档同步）

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: API / Supervisor 接入用户或组 allowlist，并在请求失败时返回鉴权诊断信息。
- [x] M2: allowlist 配置后自动禁用匿名开发旁路，补齐相关回归测试。
- [x] M3: deploy-check 未授权路径改为 auth-only report，避免无谓 preflight。
- [x] M4: 修复 `/supervisor/` 根路径兼容性，并补齐设置页鉴权状态序列化边界。
- [x] M5: 补齐 Traefik + Authelia `Forward Auth` 部署示例、文档与验证说明。
- [x] M6: 通过 review-loop 收敛剩余阻塞项与相关验证。

## References

- `./SPEC.md`
