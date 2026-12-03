# Dockrev：digest-only 镜像引用解析与 Discovery 临时 override 回退 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 已完成
- Lifecycle: archived
- Successor: -
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Created: 2026-03-21
- Last: 2026-03-21

## 实现前置条件（Definition of Ready / Preconditions）

- 目标/非目标与边界已经冻结：不做跨 tag 策略变更。
- 文档更新范围已锁定为 API reference 与 troubleshooting。
- 不涉及 schema migration 或线上 backfill。

## 文档更新（Docs to Update）

- `docs-site/docs/api-reference.md`: 更新 GHCR webhook 行为描述为 service-check 优先 + discovery fallback。
- `docs-site/docs/en/api-reference.md`: 同步英文 API 描述。
- `docs-site/docs/zh/api-reference.md`: 同步中文 API 描述。
- `docs-site/docs/troubleshooting.md`: 说明临时 override fallback 与 webhook 排障口径。
- `docs-site/docs/en/troubleshooting.md`: 同步英文故障排查。
- `docs-site/docs/zh/troubleshooting.md`: 同步中文故障排查。

## 计划资产（Plan assets）

- Directory: `docs/specs/digest-only-image-ref-discovery-fallback/assets/`
- In-plan references: `None`
- PR visual evidence source: no screenshots expected.

## 资产晋升（Asset promotion）

None

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 放宽镜像引用解析并修正相关错误文案。
- [x] M2: 修复 single-variant discovery 对失效 Dockrev 临时 override 的 fallback。
- [x] M3: 补齐 digest-only webhook / digest-tags / discovery / runtime 回归测试并同步文档。

## References

- `./SPEC.md`
