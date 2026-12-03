# Dockrev：check 提速（无更新跳过 snapshot）+ digest tags 异步去重采集 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: snapshot 采集已从 check 主链路剥离为独立去重任务，含 startup 预热与 digest 变化触发，snapshot API 支持 pending 且前端轮询；后端测试与前端 lint/build 通过，进入快车道 PR 提交流程。
- Legacy source: `docs/plan/4cn9r:check-snapshot-decouple-worker/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1 完成：check 链路与 snapshot 采集解耦，无更新 service 不再触发 snapshot 扫描/持久化。
- M2 完成：全局 snapshot 存储（`image_repo + digest + host_platform`）+ 去重 worker，多 service 同 key 仅采集一次。
- M3 完成：startup 预热（已有 `current_digest`）与 update/runtime_scan 后 digest 变化触发增量采集。
- M4 完成：`digest-tags-snapshot` 返回 `ready/pending` 两态，缺失时 enqueue；前端 popover 显示“采集中”并按 `retryAfterMs` 轮询，关闭即停止。
- M5 完成：自动化验证通过并提交 PR（快车道，2026-02-23）。
- 验证命令：`cargo test -p dockrev-api`、`bun run --cwd web lint`、`bun run --cwd web build`；测试覆盖 check 不触发 snapshot 持久化、pending → ready、全局去重、启动预热与 digest 变化触发。

## References

- `./SPEC.md`
- `docs/plan/4cn9r:check-snapshot-decouple-worker/PLAN.md`
