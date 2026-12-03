# Dockrev supervisor 自动识别（labels-first + inspect fallback）与 best-effort semver tag 拉取 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: active
- Implementation: 尚未实现（Status=待实现）：labels-first 目标识别、inspect fallback 与 best-effort semver tag 拉取均待落地。
- Legacy source: `docs/plan/nxjyx:supervisor-auto-match-and-semver-pull/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- 未完成 M1：supervisor auto-match 改为 labels-first + inspect fallback，并补齐 dangling 场景回归测试。
- 未完成 M2：更新任务 best-effort semver pull（supervisor + dockrev-api）与回归测试、summary/log 输出。
- 未完成 M3：文档合同同步（更新 Plan 0012 config contract，说明 resolution order 与 semver pull 行为）。
- 计划测试门槛（尚未执行，无结果）：`cargo fmt --all -- --check`、`cargo clippy --workspace --all-targets --all-features -- -D warnings`、`cargo test --workspace --locked --all-features`。
- 计划要求单测覆盖 dangling 场景（fake docker：`docker ps` 输出 image id；`docker inspect` 的 `Config.Image` 为 `repo:tag`），当前未落地。
- 已知缺口：自动识别在 `docker ps` 显示短 image id 时仍可能失败；semver tag 拉取尚未接入。

## References

- `./SPEC.md`
- `docs/plan/nxjyx:supervisor-auto-match-and-semver-pull/PLAN.md`
