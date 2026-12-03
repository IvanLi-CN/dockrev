# Dockrev：Release Snapshot Queue 对齐与 #176 补发 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: 作废（被 ADR 0008 的 PR label release identity 合同替代）
- Lifecycle: superseded
- Successor: `docs/adr/0008-pr-label-release-identity.md`
- Implementation: 合同已被后继取代；历史实现事实见下方记录。
- Created: 2026-03-23
- Last: 2026-03-23

## 实现前置条件（Definition of Ready / Preconditions）

- snapshot JSON shape、queue 语义与 manual backfill 约束已明确。
- release workflow 继续保留无前缀 stable tag 与 `head_sha` dispatch 接口的兼容要求已冻结。
- live quality-gates 的鉴权来源已明确为 `secrets.GITHUB_TOKEN`。

## 文档更新（Docs to Update）

- `README.md`: 更新 release topology、snapshot queue、manual backfill 与 authenticated live quality-gates 说明。
- `docs/specs/README.md`: 增加本 spec 索引行。
- `docs/specs/quality-gates-final-alignment/SPEC.md`: 记录 authenticated live-gates 已落到 CI 显式步骤。

## 计划资产（Plan assets）

- Directory: `docs/specs/release-snapshot-queue-alignment/assets/`
- In-plan references: `![...](./assets/<file>.png)`
- PR visual evidence source: maintain `## Visual Evidence (PR)` in this spec when PR screenshots are needed.
- If an asset must be used in impl (runtime/test/official docs), list it in `资产晋升（Asset promotion）` and promote it to a stable project path during implementation.

## 资产晋升（Asset promotion）

None

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: 新增 `release_snapshot.py` 与自测脚本，冻结 snapshot schema 和 first-parent 版本计算。
- [x] M2: `CI (main)` 增加 snapshot materialization，`CI (PR/main)` 拆分并接入 authenticated live quality-gates。
- [x] M3: `Release` workflow 改为消费 snapshot queue、支持 queue continuation 与 manual backfill。
- [x] M4: README / specs / contract checks 同步完成，并完成本地验证。
- [ ] M5: 远端 PR 合并后补发 `#176` 对应 `0.34.1`，验证 tag / GitHub Release / GHCR 到位。

## References

- `./SPEC.md`
