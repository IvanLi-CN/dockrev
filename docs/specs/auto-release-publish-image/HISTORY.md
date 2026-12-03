# 自动发布与 GHCR 镜像同步发布 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 同步语义冻结为“不允许半发布”：镜像 push 成功是创建/更新 Release 的前置条件，避免出现 Release 与镜像不一致。
- 发布顺序冻结为“先推镜像、后建 Release”，而非先建 Release 再补镜像。
- 已拒绝严格的原子回滚：发布验证不增加 `docker pull` / `docker inspect` 二次校验，以镜像 push 成功为准。
- 允许的失败残留：镜像成功、Release/asset 失败时保留镜像且不清理/回滚，workflow 直接失败并输出可重试说明；这是为降低复杂度而接受的边界。
- 触发策略冻结为仅 `workflow_run`，明确拒绝 `release: published` 兜底路径。
- 已知约束：严格原子性可能需要额外清理/回滚机制，本计划以可预测的失败语义替代。
- 后续替换事实：发布入口改为单一 `target` 手动决策，Release 从已合并 `main` 源码执行，并通过身份绑定 bundle 与镜像摘要记录保证一致性；`workflow_run` 与“先镜像后 Release”的自动顺序契约退化为历史。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
