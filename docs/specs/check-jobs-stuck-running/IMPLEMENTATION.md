# Dockrev API：修复 check jobs 长时间卡在 running 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 已交付；实现覆盖与验证事实见下方记录。
- Legacy source: `docs/plan/fay4j:check-jobs-stuck-running/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- 后端：`/api/checks` 执行改为后台任务，HTTP 请求断开不再终止 job；响应返回 `checkId`。
- 后端：统一收尾，成功/失败均调用 `finish_job`，失败路径写入 error log 与 summary，`finishedAt` 必定写入。
- 后端：registry 请求增加超时保护，排除单请求无界阻塞。
- 验证：`cargo test -p dockrev-api` 通过；回归测试覆盖请求提前取消仍能完成 job、超时失败写入终态。
- 交付：PR #48（2026-02-03）。

## References

- `./SPEC.md`
- `docs/plan/fay4j:check-jobs-stuck-running/PLAN.md`
