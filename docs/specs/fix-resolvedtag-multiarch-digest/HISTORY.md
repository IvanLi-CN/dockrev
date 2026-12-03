# Dockrev API：修复 multi-arch 镜像 resolvedTag 推测与 digest 对齐 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 选择“统一到 index digest”而非“让 registry 侧返回平台 digest”：当时观察到 Docker 运行态 `RepoDigests` 多为 index digest，改一处即可对齐，改动面最小。
- 接受 digest 展示值口径变化（子 manifest digest → index digest）：index digest 可用于 `repo@sha256:<digest>` 拉取且跨平台一致，更贴近实际。
- 明确不碰 candidates 选择策略：把“推测当前版本”与“选择候选版本”解耦，避免一个修复引入新的版本倒挂。
- 替代事实：该单口径方案在 `docs/specs/fix-resolvedtag-platform-digest-match/SPEC.md` 中被 index/platform 双口径匹配取代（运行态 digest 在部分环境是平台子 manifest digest）。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
