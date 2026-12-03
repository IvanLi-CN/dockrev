# Dockrev API：candidates 接口稳定性 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: registry 请求已加超时与并发上限，manifest fan-out 失败降级为 `digest=null` / `archMatch=unknown`，接口在目标时间内稳定返回；回归测试通过。
- Legacy source: `docs/plan/yh457:candidates-endpoint-stability/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- 后端：为 registry 请求增加超时与并发上限，消除单请求长期阻塞与扇出失控。
- 后端：manifest fan-out 降级，失败/超时条目保留于 `candidates[]` 且 `digest=null`、`archMatch=unknown`。
- 接口目标：`/api/services/:id/candidates` 在 ≤ 8s 内返回，不再触发浏览器 `net::ERR_HTTP2_PROTOCOL_ERROR`。
- 验证：`cargo test -p dockrev-api` 通过；回归测试覆盖慢 registry 不无限等待。
- 交付：PR #46（2026-02-02）。

## References

- `./SPEC.md`
- `docs/plan/yh457:candidates-endpoint-stability/PLAN.md`
