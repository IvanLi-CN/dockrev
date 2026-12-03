# Dockrev：撤销 #162，改为显式 tag 驱动的更新契约 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-11
- Last: 2026-03-11

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 新规格落地并替代 ``semver-pull-raw-tag-fallback``，统一 `/api/updates` 与 webhook update 的显式 tag 契约。
- [x] M2: 后端请求校验与 updater 改造完成，删除 OCI version / semver pull 推断。
- [x] M3: Web UI、mock、API docs 与回归测试同步完成。

## References

- `./SPEC.md`
