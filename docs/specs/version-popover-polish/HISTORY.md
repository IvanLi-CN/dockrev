# Dockrev Web：版本气泡可用性修复 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 完整列表优先于采样/摘要：此阶段的诉求是「能确认是否完整列出」，先给全量，再靠 `max-height` + 滚动控制占用。
- 用气泡替代 modal 内的原生 `title`：`title` 无法承载结构化字段，也无法控制遮挡，与主规范的移除结论一致。
- 文案精简而非继续加解释：冗余提示（如「将拉取镜像并重启容器；失败可能触发回滚。」）与确认信息密度冲突。
- `?` 的原因必须分条给出（`resolvedTag` 缺失 / raw tag 非 semver / digest 未知 / 多 patch）：只显示问号会让排查回到命令行。
- 明确不改推测逻辑与候选选择策略：本规格只改善展示与可追溯性。
- 风险结论：tags 列表可能较长，必须保证 popover 不溢出 viewport；后续 `version-popover-list-toggle` 因此改为默认折叠以降低噪音。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
