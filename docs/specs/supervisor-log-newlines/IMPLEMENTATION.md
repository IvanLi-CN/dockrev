# Dockrev `/supervisor` 日志区域换行修复 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 日志渲染已解码字面量 `\\n`/`\\r\\n` 并以保留空白容器按行展示，补齐最小回归测试；计划未记录具体测试输出。
- Legacy source: `docs/plan/9wyaj:supervisor-log-newlines/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1 已完成：日志渲染解码 `\\n` 并保留真实换行，长行可换行/滚动，复制文本仍为多行。
- M2 已完成：补充最小回归测试。
- 计划未列出验证命令与运行结果；风险提示：若字面量来自后端双重转义，可能需后端一并修正。

## References

- `./SPEC.md`
- `docs/plan/9wyaj:supervisor-log-newlines/PLAN.md`
