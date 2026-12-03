# Dockrev：Cleanup 顶部按钮图标与估算兜底收口 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-04-06
- Last: 2026-04-07
- Notes: fast-track（PR #205 released as 0.39.3；2026-04-07 follow-up hardens runtime estimate fallbacks so Cleanup no longer stalls on unknown sizes when daemon metadata is missing）

## 实现前置条件（Definition of Ready / Preconditions）

- Cleanup unknown 语义、按钮 icon 取值与估算兜底来源已冻结。
- 已确认该 follow-up 不修改 cleanup API schema，只做实现收口与 copy 修正。
- Storybook 已存在 `Pages/CleanupPage` 入口，可作为视觉证据主源。

## 文档更新（Docs to Update）

- `docs/specs/README.md`: 新增本 follow-up 索引并同步状态
- `docs/specs/cleanup-estimate-fallback-and-topbar-icons/SPEC.md`: 记录实现结果、视觉证据与状态

## 计划资产（Plan assets）

- Directory: `docs/specs/cleanup-estimate-fallback-and-topbar-icons/assets/`
- In-plan references: `![...](./assets/<file>.png)`
- Visual evidence source: maintain `## Visual Evidence` in this spec when owner-facing or PR-facing screenshots are needed.

## 资产晋升（Asset promotion）

None

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: Cleanup 后端补齐 volume / builder cache 估算兜底，并覆盖 parser + fallback 回归测试
- [x] M2: Cleanup 页顶部按钮 icon 与 unknown copy 收口完成，Storybook stories/autodocs/play 同步更新
- [x] M3: 视觉证据、spec sync、验证与 PR 收敛完成

## References

- `./SPEC.md`
