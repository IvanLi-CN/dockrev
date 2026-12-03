# Dockrev：候选版本号推断（candidate resolved tag） 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 2026-02-21 完成 M1/M2：后端 `candidate.resolvedTag` 推断、持久化、API 输出与回归测试，前端候选展示切换为 resolved 优先，前端构建验证通过。
- Legacy source: `docs/plan/rc9kk:fix-candidate-version-inference/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1（已勾选）：后端 `candidate.resolvedTag` 推断 + 持久化 + API 输出 + 回归测试。
- M2（已勾选）：前端候选版本主展示切换到 resolved 优先 + 场景验证。
- 验证：计划记录 2026-02-21 完成 M1/M2，并“通过前端构建验证”；最小验证命令为 `cargo test -p dockrev-api resolved_tag_inference`、`cargo test -p dockrev-api candidate`、`bun --cwd web build`。
- 当前实现仍保留 candidate resolved 推断（`crates/dockrev-api/src/api/operations/version_inference.rs`、`crates/dockrev-api/src/api/stacks.rs`），前端 `web/src/candidateVersionState.ts` 保留 legacy `candidate.resolvedTag` 读取。
- 已知缺口：digest tags snapshot 受扫描深度与 registry 超时影响，推断结果可能不完整；无 semver 可推断时按设计回退原始 tag。

## References

- `./SPEC.md`
- `docs/plan/rc9kk:fix-candidate-version-inference/PLAN.md`
