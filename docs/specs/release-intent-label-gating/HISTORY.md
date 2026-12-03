# 发布意图标签与自动发版限制 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 用 PR 标签显式声明“是否发版 + bump 等级”，而不是继续依赖 `Cargo.toml` 自动 patch；拒绝 docs-only 变更产生版本噪音。
- 标签集合冻结为 `type:docs|type:skip|type:patch|type:minor|type:major`，互斥且必须 1 个；缺失/冲突/未知在 PR 阶段失败。
- 对不确定性采取保守策略：GitHub API 失败/超时、无法关联 PR、多个关联 PR 均跳过自动发版，宁可漏发也不误发。
- tag 命名继续使用 `<semver>`；历史 `v<semver>` 只作为占用判断，避免双形态冲突与重复发版。
- 安全约束：PR Label Gate 曾使用 `pull_request` 默认检出 `refs/pull/<n>/merge` 并执行 PR 内脚本，可被 PR 修改 gate 脚本绕过；修复方向优先“不检出 PR 代码”，备选为检出 base SHA。最终实现选择不检出 PR 代码，并固定 concurrency key。
- 依赖与风险：commit→PR 映射依赖 GitHub API 与最小只读 token；标签策略会改变维护流程（谁打标签、何时打、缺失如何处理），否则可能阻塞合并。
- 后续替换事实：标签驱动身份先由 ADR 0008 接管，随后被 target-only 手动发布（ADR 0015 → ADR 0022）取代；当前发布合同中没有标签输入，版本只由基线发布历史与单一 `target` 决定。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
