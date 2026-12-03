# Dockrev Compose 项目自动发现（Auto-Discovery）演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 项目唯一键定为 `com.docker.compose.project`，而非 compose 文件路径：路径可能因多文件覆盖或挂载差异变化，labels 才是运行态身份。
- `config_files` 规范化选择 “split/trim/dedupe 且保序不排序”：compose 多文件覆盖存在顺序语义，排序会掩盖真实优先级。
- 自动发现不设 enable 开关：作为基础能力强制启用，避免环境差异导致“忘记开启”而漏发现。
- 拒绝推断缺失 compose 路径：无可靠证据不注册，宁可留空并在聚合组中暴露原因。
- 移除手动注册 `POST /api/stacks` 并清理历史 stack-bound 数据是破坏性变更：需在发布说明与日志中可见，并评估历史 jobs/backup 记录保留影响。
- `missing` 项在进程重启后默认隐藏（自动归档 `auto_archive_on_restart`）可能掩盖真实故障（容器短暂消失、docker 访问失败、compose 挂载缺失），因此保留 `lastError`/`lastSeen`/`lastScan` 可追溯信息，并在项目再次出现时自动解除归档恢复展示。
- 允许归档 active 的 stack/service 会使主视图“看起来正常但关键对象被收纳”：因此归档对象仍参与 check/update 计算但不发送通知，且恢复入口必须明显可用。
- 归档统一为 `archived=true` 而非硬删除：使误归档可恢复，并让 UI 归档视图能按 stack 成组呈现。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
