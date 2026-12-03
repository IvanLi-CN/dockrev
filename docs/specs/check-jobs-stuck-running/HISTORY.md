# Dockrev API：修复 check jobs 长时间卡在 running 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 选择把 `/api/checks` 从请求内同步执行改为后台 spawn，而不是延长网关/客户端超时：job 生命周期本就不应绑定 HTTP 连接。
- 以“所有退出路径都必须 `finish_job`”统一收尾，替代针对个别异常的补丁式处理，避免再次出现无 `finishedAt` 的孤儿 running job。
- 超时与并发策略刻意保守，避免误伤慢 registry；缓存/重试退避只在必要时再引入。
- 明确不动候选 tag 选择与版本推测逻辑，也不引入新队列/worker 系统，把范围压制在触发与收尾行为。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
