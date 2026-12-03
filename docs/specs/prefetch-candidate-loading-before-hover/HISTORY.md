# Dockrev：候选版本首屏预取加载态（修复 latest 悬浮后才加载） 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-02-28: 创建规格，冻结范围、接口与验收标准。
- 2026-02-28: 完成实现与回归；`lint/build/build-storybook/test-storybook` 全部通过。
- 2026-02-28: 按 review 反馈修复预取计时器清理与 digest 切换首帧加载态一致性问题。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
