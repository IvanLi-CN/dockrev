# Dockrev API：candidates 接口稳定性 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 浏览器侧 `net::ERR_HTTP2_PROTOCOL_ERROR` 被判断为服务端长时间不响应导致网关/上游断连，因此在服务端加超时与并发上限，而不是在前端加重试或改协议。
- 部分 manifest 查询失败选择“降级返回 `digest=null` + `archMatch=unknown`”而不是整体失败：候选列表其余部分仍有价值，前端可表达不可选/不可聚合。
- 失败必须以明确 HTTP 错误呈现，禁止让调用方观测到协议级错误或无限加载。
- 并发上限是必要约束：单纯提高并发会触发 registry rate limit；缓存被视为后续可选项而非本计划必需。
- 候选 tag 挑选策略与版本推测规则被明确排除，避免稳定性修复改变选择结果。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
