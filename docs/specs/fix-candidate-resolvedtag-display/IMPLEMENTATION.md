# Dockrev Web：候选版本展示统一优先使用 resolvedTag 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 共享 helper 抽取与三处页面替换完成，单测与 `bun run build` 通过，PR 已创建且 checks 结果明确；前端候选展示当前仍走 resolved 优先。
- Legacy source: `docs/plan/rsezg:fix-candidate-resolvedtag-display/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1（已勾选）：docs freeze（计划与索引入库）。
- M2（已勾选）：统一 helper 与页面替换完成（Overview / Services / ServiceDetail）。
- M3（已勾选）：单测与构建通过。
- M4（已勾选）：PR 创建并 checks 结果明确。
- 验证：计划记录新增前端单测覆盖 resolved 优先/回退 raw/非法 resolved 回退，并记录 `bun run build` 通过。
- 现状：`web/src/candidateVersionState.ts` 与 `web/src/versionDisplay.ts` 承载共享展示规则，三处页面无重复实现。
- 已知缺口：semver 判定规则调整时需要同步修改共享 helper 及其测试。

## References

- `./SPEC.md`
- `docs/plan/rsezg:fix-candidate-resolvedtag-display/PLAN.md`
