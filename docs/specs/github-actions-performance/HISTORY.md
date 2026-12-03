# GitHub Actions 构建提速 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 选择方案 B（均衡）：按变更路径做 job gating + 关键缓存；拒绝方案 A（仅缓存与去重，收益不足）与方案 C（把重型检查移到 main/nightly/手动，覆盖率风险过高）。
- arm64 构建改到原生 `ubuntu-24.04-arm` runner，以消除 QEMU 下“arm64 慢于 amd64 数十分钟”的瓶颈；`ubuntu-22.04-arm` 作为 fallback。
- Docker 采用“产物优先”打包；接受的代价是本地 `docker build` 需要先生成产物（需提供一键脚本/Make target 补偿），以及 workflow 复杂度与可观测性要求提高。
- Buildx GHA cache 采用 best-effort：cache 基础设施偶发故障不应让 build 失败。
- 风险：过度缓存（如缓存 `target/`）可能使 save/restore 变慢；gating 规则不严谨可能跳过实际受影响的检查；产物优先必须保证产物与源码同一 commit/版本，跨 job 时用 artifact 命名约束避免串货。
- 实现后取代事实：后续 CI 合同围绕 fast main gate、source-build release gate、Storybook 分片与 exact-SHA candidate readiness 重组，本计划的 PR job-gating 与 workflow 计时口径不再作为当前合同。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
