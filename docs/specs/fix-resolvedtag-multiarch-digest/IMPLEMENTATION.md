# Dockrev API：修复 multi-arch 镜像 resolvedTag 推测与 digest 对齐 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: superseded
- Implementation: 2026-02-05 以 PR #57 交付：registry manifest 解析改为优先返回 header digest，multi-arch 下 `resolvedTag` 可产出，`cargo test -p dockrev-api` 通过。
- Legacy source: `docs/plan/2dkvs:fix-resolvedtag-multiarch-digest/PLAN.md`（pending delete approval）
- Successor: `docs/specs/fix-resolvedtag-platform-digest-match/SPEC.md`

## Coverage / rollout summary

- 交付物：PR #57；registry manifest 在 multi-arch manifest-list 下返回 `Docker-Content-Digest`（index digest），与运行态 `RepoDigests` 对齐。
- 验证：`cargo test -p dockrev-api` 通过；新增单测覆盖 multi-arch 下优先 header digest 的解析行为。
- 已知口径变化：candidate/current 的 digest 显示值从子 manifest digest 变为 index digest。
- 后续替代：次日 `docs/specs/fix-resolvedtag-platform-digest-match/SPEC.md` 把匹配扩展为 index/platform 双口径，本计划“仅以 index digest 匹配”的合同随之失效；更后续由 `docs/specs/version-inference-convergence/SPEC.md` 收敛推断数据源。

## References

- `./SPEC.md`
- `docs/plan/2dkvs:fix-resolvedtag-multiarch-digest/PLAN.md`
