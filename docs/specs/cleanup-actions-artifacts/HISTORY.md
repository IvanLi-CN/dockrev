# Release 成功后清理 Actions Artifacts 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 清理策略冻结为“仅成功时立即清理”：成功发布后 artifacts 对外不再有价值（以 GHCR + GitHub Release Assets 为准）。
- 失败时不做立即删除，保留关键 artifacts 用于排障；默认保留期设为最短 `retention-days: 1` 作为兜底。
- `.dockerbuild` build record 无法设置保留期且不需要保留，失败路径也应主动删除，避免长尾存储占用。
- 已拒绝：清理/压缩 Actions cache（`actions/cache`、buildx `type=gha`），本计划只处理 artifacts。
- 已知风险：最短保留期 `1` 天可能不足以覆盖跨时区排障窗口；如需更长窗口需重新冻结策略。
- cleanup 必须晚于发布步骤执行，并对 GitHub API 临时失败具备重试/容错；重跑 cleanup 必须幂等。
- 后续替换事实：发布输入改为 exact-SHA 准备产物与 readiness receipt，Release 只校验受限保留的 bundle；run 级 artifacts 清理不再是当前合同的一部分。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
