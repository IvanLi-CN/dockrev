# Dockrev：仅同 tag 的新 digest 更新（digest-only candidate） 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 用“产品口径收敛”取代“继续修正跨 tag 候选选择”：`8-alpine → 9.0.2` 这类跨标签升级在语义上不可接受，逐条修排序规则无法根治。
- 更新目标固定为 `repo@sha256:<digest>`：把“什么算新版本”与“实际拉取内容”绑定到同一扫描事实，消除列表与弹窗数据源不一致导致的误更新。
- 更新时校验 `targetDigest` 与 DB 中 `svc.candidate.digest` 一致，不一致返回 409 而非静默重扫：强制用户看到扫描与实际状态漂移，避免“偷偷升级”。
- 破坏性移除 `GET /api/services/:id/candidates`：同仓库 Web 同步移除调用以消解风险，外部客户端另行评估。
- runtime digest 缺失时不产生 candidate：宁可不报，也不误报。
- 测试策略：除本地测试外要求在 `codex-testbox` 做真实 Docker/Compose 集成验证，且清理严格限定在本次 run 资源（禁止全局 prune）。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
