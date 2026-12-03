# Dockrev API：解析带后缀的数字 tag（15-alpine 等） 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 2026-02-02 实现并合并（PR #47）：`parse_version()` 支持数字前缀解析，`15-alpine`/`15.6-alpine`/`5.1.4_v2.0.11` 均可解析，回归测试通过。
- Legacy source: `docs/plan/qsfyj:version-tag-prefix-parsing/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- 交付：`crates/dockrev-api/src/ignore.rs::parse_version()` 增加数字前缀提取与 coercion；单测 `parse_version_prefix_numeric` 覆盖 `15-alpine`、`15.6-alpine`、`5.1.4_v2.0.11`、`sha-5177f0e`。
- 验证：计划记录 `cargo test -p dockrev-api` 通过；实现并合并于 PR #47。
- 当前代码保留同一解析逻辑，仍服务于版本推断与排序。
- 后续替代（仅候选选择部分）：原“解析失败则字典序兜底”的候选选择路径已被 `docs/specs/fix-floating-tag-candidate-selection/SPEC.md` 与随后的同 tag digest-only 口径（`docs/specs/same-tag-digest-only-updates/SPEC.md`）取代，`select_candidate_tag()` 已不存在。
- 已知影响：解析能力增强后更多 tag 被判为可比较版本，列表状态分布可能从“需确认”转为“跨标签版本/按当前标签序列”。

## References

- `./SPEC.md`
- `docs/plan/qsfyj:version-tag-prefix-parsing/PLAN.md`
