# 拆分 Dockrev / dockrev-supervisor 镜像 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 拆分理由是解除运维心智耦合：`dockrev` 与 `dockrev-supervisor` 复用同一镜像会联动“supervisor latest 更新”与“Dockrev 版本意图”，存在联动升级风险。
- 选择两个独立镜像而非继续用 `command` 区分：supervisor 镜像默认 `CMD` 即可运行，部署无需额外覆写。
- 保留向后兼容：现有 `ghcr.io/ivanli-cn/dockrev` 镜像不变，且可选择性保留 supervisor 二进制以兼容历史部署。
- supervisor 推送 `:latest` 是刻意的部署意图（生产“总是最新执行器”），与 Dockrev 的版本化 tag 解耦。
- 已拒绝：重新设计版本选择 UI、修改 supervisor 对 target compose 的发现/消歧逻辑、写回 compose/.env 或要求运维新增 override 参数。
- 已知权衡：新增镜像仓库带来额外发布与扫描成本；跨 1 个 major 的 supervisor/Dockrev 兼容性属于发布契约约束。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
