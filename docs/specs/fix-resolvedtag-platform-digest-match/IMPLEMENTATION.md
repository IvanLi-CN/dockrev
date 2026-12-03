# Dockrev API：resolvedTag 推测兼容 runtime platform digest 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 2026-02-06 交付（PR #61）：registry manifest 同时暴露 index 与平台 digest，resolvedTag 与 no-update fast-path 均支持双口径匹配，`cargo test -p dockrev-api` 通过。
- Legacy source: `docs/plan/n2z72:fix-resolvedtag-platform-digest-match/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- 交付：Platform digest 匹配路径 + 等价判定同时用于 resolvedTag 推断和 no-update fast-path；PR #61。
- 验证：`cargo test -p dockrev-api`；补齐三类单测（manifest 暴露双 digest、platform digest 命中 resolvedTag、platform digest 清除候选）。
- 当前代码仍保留 `platform_digest` 字段与对应回归测试（`api/tests/suite_27.rs`），合同未被回退。
- 后续关联：`docs/specs/version-inference-convergence/SPEC.md` 将推断数据源统一到 `image_digest_tags_snapshots`，digest 等价语义不变。

## References

- `./SPEC.md`
- `docs/plan/n2z72:fix-resolvedtag-platform-digest-match/PLAN.md`
