# Dockrev API：candidates 接口稳定性

> 本主题合同已交付并冻结；当前实现覆盖与验证事实见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

线上 `/api/services/:id/candidates` 在浏览器侧可复现 `net::ERR_HTTP2_PROTOCOL_ERROR`，导致候选列表、版本 tags 气泡等功能不可用或长时间卡住。推测根因：接口实现对 registry 的 tags + manifests 查询存在扇出且无超时控制，触发边缘网关/上游连接被中断。

## 目标 / 非目标

### Goals

- `/api/services/:id/candidates` 能稳定返回：成功为 HTTP 200 + 合理候选列表；失败为明确的 HTTP 错误响应，而不是浏览器级协议错误。
- 即使部分 manifest 查询失败/超时，接口仍能快速返回：失败项允许 `digest=null`（前端按不可选/不可聚合降级）。

### Non-goals

- 不改变“候选 tag 的挑选策略”与“版本号解析/推测”规则（另立计划处理）。
- 不做 UI 交互调整与样式优化（已有功能按接口恢复即可）。

## 范围（Scope）

### In scope

- 后端：为 registry 请求增加超时与并发上限，避免单个请求长期阻塞。
- 后端：对 manifest fan-out 做降级——失败/超时返回 `digest=null`，其余项继续返回。
- 测试：补回归测试，覆盖“慢 registry 也不会无限等待”。

### Out of scope

- UI 交互调整与样式优化。

## 需求（Requirements）

### MUST

- registry 请求具备超时与并发上限，接口整体在可接受时间内完成（目标 ≤ 8s）。
- manifest fan-out 失败/超时时，对应 tag 仍出现在 `candidates[]` 中，`digest=null`，`archMatch=unknown`，其余项正常返回。
- 失败路径返回明确 HTTP 错误，不产生浏览器 `ERR_HTTP2_PROTOCOL_ERROR`。

### SHOULD

- Web 侧“加载中”在合理时间内结束：成功展示，或明确提示“候选列表不可用”。

## 行为规格

- 成功响应：HTTP 200 + 候选列表，单次调用目标耗时 ≤ 8s。
- 降级响应：部分 manifest 查询超时/失败时，`candidates[]` 仍包含该 tag，`digest=null` 且 `archMatch=unknown`；前端据此按不可选/不可聚合降级。
- 错误语义：接口失败返回明确 HTTP 错误码，而不是让浏览器观测到 HTTP/2 协议错误或无限等待。
- 并发控制：registry 查询设并发上限（提高并发可能触发 registry rate limit，必要时再引入缓存）。

## 验收标准

- Given 调用 `/api/services/:id/candidates`，Then 响应应在可接受时间内完成（目标：≤ 8s），且不再产生浏览器 `ERR_HTTP2_PROTOCOL_ERROR`。
- Given registry 的部分 tag manifest 查询超时/失败，Then 返回的 `candidates[]` 仍包含该 tag，但 `digest=null`（并标明 archMatch=unknown）。
- Given Web 侧版本气泡 / 目标版本选择器触发该接口，Then “加载中”会在合理时间内结束（成功展示或明确提示“候选列表不可用”）。

## 验证

- `cargo test -p dockrev-api`
- 回归测试覆盖“慢 registry 也不会无限等待”。

## 参考

- `crates/dockrev-api`
- `web/`
- `docs/plan/yh457:candidates-endpoint-stability/PLAN.md`（pending delete approval）
