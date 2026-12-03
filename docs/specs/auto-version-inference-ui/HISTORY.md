# Dockrev：自动推测当前版本号（floating tag 反推 + UI 交互对齐） 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- digest 口径冻结为“运行中容器 digest”而非 registry tag digest：避免用推测值去推测，并保证 `digest(tag) == runtime_digest` 的判断有实际意义。
- `resolvedTag` 选“最高 semver”、`resolvedTags` 返回全部匹配：既能对用户给出一个可解释的当前版本，也保留解释性；选择“候选版本自身优先”以贴合“升级到候选版本”的预期。
- 非 semver tag（`stable`/`prod`）不参与推断：规则必须可解释，宁可降级也不误导。
- 多个 digest 并存（滚动更新）或无法访问 Docker 时降级为不推测：放弃部分覆盖率换取不误报。
- 候选 digest 与运行 digest 相同即视为无更新：把 digest 作为最终事实，消除 tag 语义带来的误报。
- 后记：`resolvedTag` 推断的数据源在 `docs/specs/version-inference-convergence/SPEC.md` 中收敛为 `image_digest_tags_snapshots` 单数据源；同序列/跨 tag 的状态判定在 `docs/specs/same-tag-digest-only-updates/SPEC.md` 中被“同 tag digest-only”口径取代，`resolvedTag` 仅保留展示语义。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
