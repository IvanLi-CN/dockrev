# GitHub Packages Webhook 自动注册 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 已完成后端 settings/resolve/sync/receiver、Web UI Settings 配置区、测试补齐与 README 使用说明（2026-01-31）。
- Legacy source: `docs/plan/hkr8b:github-package-webhook-registration/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1 已勾选：后端 settings + resolve + DB 契约落地（含 PAT 掩码策略）。
- M2 已勾选：webhook sync（GitHub API 客户端 + 幂等逻辑 + 冲突处理）。
- M3 已勾选：webhook receiver（签名校验 + delivery 去重 + 触发 discovery job）。
- M4 已勾选：Web UI Settings 配置区（repo 勾选 + PAT 掩码 + callback URL 默认值 + 同步按钮）。
- M5 已勾选：测试补齐 + README 使用说明。
- 交付节奏：2026-01-30 创建计划并支持多 owner targets、重复 webhook 用户确认后删除、要求先配置 PAT；2026-01-31 完成实现（后端/前端/测试/README）。
- 计划声明的验证范围：target 解析、webhook 幂等匹配、签名校验与 delivery 去重的单元测试；settings GET/PUT 掩码、sync 三种 hook 场景与 receiver 的集成测试；Storybook mocks 与既有 Rust tests + TypeScript typecheck。
- 已知缺口：本计划未记录 PR 号或 run ID；风险备注指出 `package.repository` 可能缺失，需要容错的 owner/repo 提取与合理降级触发。

## References

- `./SPEC.md`
- `docs/plan/hkr8b:github-package-webhook-registration/PLAN.md`
