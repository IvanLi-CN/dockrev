# Dockrev Web：一键执行更新（service/stack/all）与自我升级策略 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 复用既有 `POST /api/updates`，只在前端增加入口与 UX，避免为“从 UI 触发”新增后端契约。
- 自我升级必须由独立于 Dockrev 生命周期的执行者完成：Dockrev 重启会中断自身执行的更新，状态与审计不可恢复。
- 默认方案是新增 `dockrev-supervisor`，通过反代把 `/supervisor/` 指向该服务，使自我升级页面在 Dockrev 宕机时仍可用。
- compose 定位优先读取 Dockrev 容器的 compose labels；label 缺失或路径不可读时回退到显式配置 `DOCKREV_SUPERVISOR_TARGET_COMPOSE_FILES`。
- supervisor 健康探测指向需鉴权的 `/self-upgrade`，避免把公开但未配置的端点误判为可用。
- 自我升级失败的 rollback 不得误报成功；失败状态必须落盘，避免进程异常后长期停留在 running。
- 已拒绝：RBAC/多角色权限模型、为普通服务更新引入宿主机 agent、在 UI 请求内同步执行更新（改为创建 job 后后台执行）。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
