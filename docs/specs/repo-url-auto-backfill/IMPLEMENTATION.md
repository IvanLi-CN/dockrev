# Dockrev：repoUrl 自动回填与历史空值修复 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-26
- Last: 2026-03-26

## 实现前置条件（Definition of Ready / Preconditions）

- 自动回填以后台 job 实现、而非 UI 按钮，已经锁定。
- 用户显式清空 `repoUrl` 视为永久禁用自动补齐，直到再次保存非空 URL，已经锁定。
- follow-up spec 独立于 `6uwgs`，不回写旧 spec 的完成口径，已经锁定。

## 文档更新（Docs to Update）

- `docs/specs/README.md`: 新增 follow-up spec 索引。
- `docs/specs/service-image-links-and-repo-url/SPEC.md`: 在参考中引用 follow-up spec 即可，不回写完成态口径。

## 计划资产（Plan assets）

- Directory: `docs/specs/repo-url-auto-backfill/assets/`
- In-plan references: `![...](./assets/<file>.png)`
- Visual evidence source: maintain `## Visual Evidence` in this spec when owner-facing screenshots are needed.

## 资产晋升（Asset promotion）

None

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: DB schema / settings semantics 落地 `repo_url_auto_disabled`
- [x] M2: repo link backfill worker、startup enqueue 与 discovery follow-up enqueue 落地
- [x] M3: 前端任务类型映射与服务详情页说明文案补齐
- [x] M4: Rust/Web/Storybook 回归通过并完成 spec 同步

## References

- `./SPEC.md`
