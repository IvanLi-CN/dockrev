# GitHub Actions 构建提速 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: superseded
- Implementation: 方案 B 已落地（PR job gating、原生 arm64 runner、Docker 产物优先打包、Buildx GHA cache），并记录了对照 baseline 的提速数据；CI 合同后由 exact-SHA source gate 与 candidate readiness 体系取代。
- Legacy source: `docs/plan/0005:github-actions-performance/PLAN.md`（pending delete approval）
- Successor: `docs/specs/ci-duration-optimization/SPEC.md`

## Coverage / rollout summary

- M1 已勾选：`CI (PR)` 引入变更检测并对前端重型检查做 gating（后端改动不跑 Storybook/Playwright）。
- M2 已勾选：对 `Release build check (PR)` 做 gating（仅在影响镜像/发布链路的变更时运行）。
- M3 已勾选：`CI (PR)` / `CI (main)` 去除后端 job 的 web build 依赖，Rust 检查与测试结论不变。
- M4 已勾选：`Release` 使用原生 `ubuntu-24.04-arm` runner 构建 arm64 产物，移除 QEMU 下 arm64 编译路径。
- M5 已勾选：Docker 改为“产物优先”打包（workflow 产出二进制与 `web/dist`，docker build 只 COPY）。
- M6 已勾选：Docker build 启用 buildx layer cache（GHA backend），cache 写入失败不致命。
- M7 已勾选：验证并记录提速收益。
- 实测：`CI (PR)` run `21219660095` 约 1m41s（frontend + pr-release-check 被 gating 跳过）；`Release` run `21220384586` 约 3m03s（arm64 binaries 约 27s，runner `ubuntu-24.04-arm`）。
- 历史 baseline：`Release` run `21197273148`；`CI (PR)` run `21196665469` 约 10 分钟；`CI (main)` run `21197239891`。
- 已知缺口：本计划未记录 PR 号；后续 CI 合同以 `docs/specs/ci-duration-optimization/SPEC.md` 为准。

## References

- `./SPEC.md`
- `docs/plan/0005:github-actions-performance/PLAN.md`
