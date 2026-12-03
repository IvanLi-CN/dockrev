# Dockrev Discovery `config_files` 冲突归一与 warning 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 根因是 supervisor 自升级时追加 override compose file，使同 project 内容器 `config_files` 不一致；直接判 invalid 会让 stack 不可用并误导排障。
- canonical 选择只对“按顺序 subsequence 超集”生效：顺序在 compose 多文件覆盖中有语义，不能用集合比较替代。
- 自动消解为 warning 必须同时满足 “image-only override” 与“只覆盖使用该 variant 的 service”：canonical 选择错误会导致更新时使用错误 compose files，引入覆盖/回滚风险。
- 不满足安全校验时保持 `invalid` 并输出 variants → services 诊断，而不是猜测合并。
- extra compose file 不可读时回退到所有变体交集，project 保持 `active`：临时/未挂载路径不应整体阻断发现，但必须给出挂载建议 warning。
- 拒绝新增 `degraded` 状态：复用 `active + warning`，避免状态枚举扩散到前端与契约。
- 不改变 updater guardrails/rollback，也不写回用户 compose 文件：override 策略仍由既有机制维护。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
