# Release 成功后清理 Actions Artifacts 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: superseded
- Implementation: `upload-artifact` 兜底 `retention-days: 1` 与 `cleanup-artifacts` job 已交付，并验证了成功/失败两条路径；该 run 级清理随后被 exact-SHA 准备产物与 readiness receipt 的发布流水线取代。
- Legacy source: `docs/plan/0014:cleanup-actions-artifacts/PLAN.md`（pending delete approval）
- Successor: `docs/specs/ci-duration-optimization/SPEC.md`

## Coverage / rollout summary

- M1 已勾选：为 `upload-artifact` 显式设置 `retention-days`（兜底）。
- M2 已勾选：新增 cleanup job（成功后删除本 run 的所有 artifacts，含 `.dockerbuild`）。
- M3 已勾选：验证成功/失败两条路径并冻结失败路径策略。
- 成功路径：`Release` run `21397351262`（tag `0.3.3`）artifacts=0。
- 失败路径：`Release` run `21396639515` 保留关键 artifacts（`web-dist-*` 若存在、`binaries-amd64-*`、`binaries-arm64-*`）且删除 `*.dockerbuild`。
- 基线：`Release` run `21369236545` 为 `should_release=false`（build/publish/cleanup 均 skipped），不作为验证证据。
- 示例 run：`21346306876` 展示了 `web-dist-*`、`binaries-*` 与 `*.dockerbuild` artifacts。
- 已知缺口：失败路径最短保留期 `retention-days: 1` 可能不足以覆盖跨时区排障窗口。
- 后续替换：当前 Release 不再包含 run 级 artifact 清理 job；发布输入改为经过摘要校验的受限保留产物。

## References

- `./SPEC.md`
- `docs/plan/0014:cleanup-actions-artifacts/PLAN.md`
