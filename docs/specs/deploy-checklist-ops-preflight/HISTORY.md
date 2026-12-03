# Dockrev 部署检查清单页（运维功能完整性判定）演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 检查模型只保留 `pass/fail/na` 与唯一 `PASS/FAIL`：含糊状态会让运维无法判断“功能是否真的不可用”。
- 未启用的可选功能记为 `na` + `required=false`，不阻塞整体通过：保持最小配置部署友好，避免误把可选能力缺失当部署失败。
- `feature.registry_auth` 的 required 判定采用严格本地规则：避免误判导致最小部署被错误阻塞。
- 报告接口只读、零副作用，且不做远端 registry 探测、不依赖最近 jobs/runtime scan 时效性数据：保证任意时刻可独立判定，不污染 `jobs/job_logs`。
- 不接入“启动时硬失败并非 0 退出”：部署可用性判定与进程启动策略解耦。
- 部署检查页使用独立布局与自身样式隔离，不复用 Dashboard 导航/信息布局：防止全局样式污染 checklist 的视觉与交互。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
