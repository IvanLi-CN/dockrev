# Dockrev：更新后本地 Compose Tag 稳定化，消除手动 `docker compose up -d` 回退 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-08
- Last: 2026-03-08

## 实现前置条件（Definition of Ready / Preconditions）

- 目标/非目标、范围（in/out）、约束已明确。
- 验收标准覆盖普通更新与 supervisor 两条主链路，以及 sync tag 失败分支。
- 接口契约明确为 internal-only 口径调整，无外部 schema 变更。
- 关键取舍已冻结：采用“本地 tag 对齐”，不改写 compose 文件。

## 文档更新（Docs to Update）

- `docs/specs/README.md`: 新增本规格索引项并在进度推进时同步状态。

## 计划资产（Plan assets）

- Directory: `docs/specs/compose-tag-stability/assets/`
- In-plan references: `![...](./assets/<file>.png)`
- PR visual evidence source: maintain `## Visual Evidence (PR)` in this spec when PR screenshots are needed.
- If an asset must be used in impl (runtime/test/official docs), list it in `资产晋升（Asset promotion）` and promote it to a stable project path during implementation.

## 资产晋升（Asset promotion）

None

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 普通更新链路补齐 post-health 本地 tag 对齐与失败阶段 `sync_configured_tag`
- [x] M2: supervisor 自升级链路补齐 sync request tag 与失败处理
- [x] M3: 回归测试、review-loop 收敛与快车道交付

## References

- `./SPEC.md`
