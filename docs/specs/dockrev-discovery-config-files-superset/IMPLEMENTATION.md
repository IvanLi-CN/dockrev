# Dockrev Discovery `config_files` 冲突归一与 warning 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: `config_files` variants 归一（superset 选择、交集回退、image-only override 校验）与 warning 诊断已交付，见 PR #60；计划未记录具体测试输出。
- Legacy source: `docs/plan/p43u7:dockrev-discovery-config-files-superset/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- 已交付同 project `config_files` variants 收集与确定性 canonical 选择（按顺序 subsequence superset）。
- 已交付 “image-only override” 安全校验：不满足条件时仍判 `invalid` 并输出 variants → services 诊断。
- 已交付 extra compose file 不可读时回退到交集，保持 `active` + warning 与挂载建议。
- 已交付重复路径去重与非子集冲突的可诊断信息；无 override 场景行为保持不变。
- 计划列出的验证命令：`cargo test --workspace --all-features`、`cargo clippy --workspace --all-targets --all-features -- -D warnings`、`cd web && bun run lint`（计划未记录运行结果）。
- 交付物：PR #60。

## References

- `./SPEC.md`
- `docs/plan/p43u7:dockrev-discovery-config-files-superset/PLAN.md`
