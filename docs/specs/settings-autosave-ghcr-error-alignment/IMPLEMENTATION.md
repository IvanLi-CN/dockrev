# Dockrev：Settings 自动保存串行化 + GHCR 错误归因 + PAT 预校验 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-02-26
- Last: 2026-02-26

## 里程碑（Milestones / checklist）

- [x] M1: 串行自动保存协调器（队列/去重/flush/状态）落地。
- [x] M2: `解析并添加` 改为 `flush ghcr -> resolve` 门控链路。
- [x] M3: 后端 GHCR resolve 错误 reason 语义化。
- [x] M4: 运行时 auth 字段改为只读展示，移除误导性交互。
- [x] M5: PAT 自动保存前预校验（格式 + 必填）与 Storybook 可视化验收。

## References

- `./SPEC.md`
