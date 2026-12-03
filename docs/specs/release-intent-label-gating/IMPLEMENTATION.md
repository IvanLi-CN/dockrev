# 发布意图标签与自动发版限制 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: superseded
- Implementation: 2026-01-22 落地 PR 标签 gate、保守跳过策略与标签驱动版本 bump；该标签/自动发版合同随后被 target-only 手动发布取代。
- Legacy source: `docs/plan/0006:release-intent-label-gating/PLAN.md`（pending delete approval）
- Successor: `docs/specs/release-channel-promotion/SPEC.md`

## Coverage / rollout summary

- 交付：PR 标签 gate（必须且只能一个意图标签）+ `should_release` gate + label-driven 版本 bump（major/minor/patch）。
- 交付：`type:docs` / `type:skip` 跳过自动发版；无 PR、GitHub API 失败/超时、多个关联 PR 均保守跳过并输出判定依据。
- 交付：版本 base 取语义版本最大 tag（`vX.Y.Z` 与 `X.Y.Z`，忽略非语义 tag），无 tag 时 fallback 到 `Cargo.toml`；tag 冲突时递增 patch。
- 安全修复：PR Label Gate 使用 `pull_request` + 不检出 PR 代码，避免执行来自 PR checkout 的脚本；并使用稳定 `concurrency` key（`${{ github.event.number }}`）。
- 历史事实：标签集合为 `type:docs|type:skip|type:patch|type:minor|type:major`；`should_release=false` 时整条发版链路跳过。
- 后续替换：当前 `Release` 只接受单一 `target`（`major|minor|patch|alpha|beta|rc` 或精确 SemVer），不存在 PR 标签输入或 `should_release` 判定；标签 gate 不再属于发布合同。
- 已知缺口：本计划未记录 PR 号或 run ID。

## References

- `./SPEC.md`
- `docs/plan/0006:release-intent-label-gating/PLAN.md`
