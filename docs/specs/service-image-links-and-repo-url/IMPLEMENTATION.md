# Dockrev：服务镜像外链与代码仓库字段 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-22
- Last: 2026-03-23

## 实现前置条件（Definition of Ready / Preconditions）

- 目标、范围、验收标准、外链规则与推断顺序已锁定。
- `repoUrl` 采用完整 URL 存储，非 `owner/repo` 短名。
- 列表页使用已持久化值，详情页 header 使用当前草稿值。

## 文档更新（Docs to Update）

- `docs/specs/README.md`: 新增索引项并在完成后同步状态

## 计划资产（Plan assets）

- Directory: `docs/specs/service-image-links-and-repo-url/assets/`
- In-plan references: `![...](./assets/<file>.png)`
- PR visual evidence source: maintain `## Visual Evidence (PR)` in this spec when PR screenshots are needed.

## 资产晋升（Asset promotion）

None

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: DB / API / service settings 链路补齐 `repoUrl`
- [x] M2: 服务级 repo-link inference API 落地并覆盖 OCI/GHCR/none 分支
- [x] M3: 服务详情页、服务列表页与概览页更新候选完成 registry/repo icon 外链，详情页支持 repoUrl 编辑
- [x] M4: Storybook 与自动化验证覆盖 infer + save + persisted rendering，以及概览页行内/弹窗外链渲染

## References

- `./SPEC.md`
