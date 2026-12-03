# Dockrev API：check 429 限流与中档提速 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 429 感知重试、per-host 并发闸门与 check job 级 tags/manifest 缓存均已落地并有回归测试；PR #82 的 `PR Label Gate`（run 283）与 `CI (PR)`（run 233）通过。
- Legacy source: `docs/plan/gnae4:check-429-throttle-and-speed/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- M1 完成：配置项与 `429` 重试机制落地（含单元测试）；`CHECK_CONCURRENCY` 默认 `8`，重试上限 `3`，指数退避 base `250ms` + 抖动，优先 `Retry-After`。
- M2 完成：per-host 并发闸门接入 registry 请求路径，默认 per-host `3`。
- M3 完成：check job 级 `image -> tags` 与 `image+tag+platform -> manifest` 缓存接入，含回归测试。
- M4 完成：最小验证通过并提交 PR #82；`PR Label Gate`（run 283）与 `CI (PR)`（run 233）通过。
- 背景基线：提速前示例 `check all` 任务约 6 分 36 秒，日志含多条 `registry request failed: 429 Too Many Requests`。
- 并行度现状：`check=7` 与 registry per-host `5` 已由 `docs/specs/check-parallelism-7-registry-5/SPEC.md` 接管，本计划的 `8`/`3` 为当时默认值。
- 验证命令：`cargo test -p dockrev-api`。

## References

- `./SPEC.md`
- `docs/plan/gnae4:check-429-throttle-and-speed/PLAN.md`
