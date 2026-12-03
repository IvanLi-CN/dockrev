# Dockrev：发布流程补齐 Channel 显式选择（PR + Label） 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Status: superseded by `docs/specs/release-channel-promotion/SPEC.md`
- Lifecycle: superseded
- Successor: `docs/specs/release-channel-promotion/SPEC.md`
- Implementation: 合同已被后继取代；历史实现事实见下方记录。
- Legacy source: `docs/plan/mzqkx:prerelease-channel/PLAN.md`（pending delete approval）
- Created: 2026-03-04
- Last: 2026-03-04

## 实现里程碑（Milestones / Delivery checklist）

- [x] M1: PR Label Gate 强制 `channel:stable|channel:rc` 且“必须且仅一个”。
- [x] M2: `label-gate.sh` 与 `release-intent.sh` 输出 channel 统一为 `stable|rc`。
- [x] M3: `release.yml` 按 `release_channel == rc` 控制 prerelease 与 `latest` 发布。
- [x] M4: README 文档改为 required channel 契约。
- [x] M5: 远端标签迁移：新增 `channel:stable`，将 `channel:prerelease` 重命名为 `channel:rc`。

## References

- `./SPEC.md`
