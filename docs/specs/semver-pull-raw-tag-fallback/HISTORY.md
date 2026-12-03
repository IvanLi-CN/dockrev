# Dockrev：非 service update 的 semver pull 保留 OCI 原始 tag 并回退无 v 变体 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-10: 新建规格，冻结“非 service update 的 semver pull 优先 raw tag，再回退 normalized tag”语义。
- 2026-03-10: 完成 `dockrev-api` 实现与回归测试，保持非 service update 的阻断失败语义不变。
- 2026-03-10: review-loop 补强本地 RepoTags 全候选短路、local-hit summary 记录与聚合失败尝试次数可观测性。
- 2026-03-10: 合并 `origin/main` 后补强 raw-first 去重顺序，确保先前已拉取 normalized tag 时仍会优先尝试 raw tag。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
