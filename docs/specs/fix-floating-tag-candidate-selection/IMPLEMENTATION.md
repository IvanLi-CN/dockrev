# Dockrev API：floating tag 候选选择避免版本倒挂（latest → semver） 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: superseded
- Implementation: 2026-02-10 以 PR #64 交付版本排序兜底，`cargo test -p dockrev-api` 通过；该候选选择合同已随后被同 tag digest-only 口径取代，相关代码已移除。
- Legacy source: `docs/plan/6kvn2:fix-floating-tag-candidate-selection/PLAN.md`（pending delete approval）
- Successor: `docs/specs/same-tag-digest-only-updates/SPEC.md`

## Coverage / rollout summary

- 交付：`crates/dockrev-api/src/candidates.rs::select_candidate_tag()` 在 `current_tag` 不可解析时改为版本排序取最大；PR #64。
- 验证：`cargo test -p dockrev-api`；新增 `current_tag=latest` 回归单测（`v0.2.9` vs `v0.2.11`）。
- 替代事实：2026-02-20 `docs/specs/same-tag-digest-only-updates/SPEC.md` 冻结“仅同 tag digest-only 更新”，跨 tag 候选选择被移除；`candidates.rs`、`select_candidate_tag()` 与 `/api/services/:id/candidates` 在当前代码中均不存在，本规范不再描述系统行为。
- 残留价值：其“版本排序优于字典序”的判断在 `parse_version` 的前缀数字解析中仍有对应实现（见 `docs/specs/version-tag-prefix-parsing/SPEC.md`）。

## References

- `./SPEC.md`
- `docs/plan/6kvn2:fix-floating-tag-candidate-selection/PLAN.md`
