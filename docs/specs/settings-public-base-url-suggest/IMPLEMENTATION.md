# Dockrev：Settings 空 Public Base URL 当前地址建议气泡 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-07
- Last: 2026-03-07

## 里程碑（Milestones / checklist）

- [x] M1: Settings 页新增 Public Base URL 建议值推导与 localStorage 拒绝偏好 helper（含 base path 保留）。
- [x] M2: Public Base URL 输入区新增 inline suggestion bubble 与 `自动填入` / `不` 交互。
- [x] M3: Storybook 新增可见态与已拒绝态场景。
- [x] M4: `lint` / `build` / `build-storybook` / `test-storybook` 与 `bun test web/tests/publicBaseUrlSuggestion.test.ts` 回归通过。

## References

- `./SPEC.md`
