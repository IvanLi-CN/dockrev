# Dockrev API：更新任务使用 stale container id 导致误报失败 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 根因定位为 `up -d` 触发 `Recreate` 后仍用旧的 `ps -q` container id 做 inspect；在 `docker-socket-proxy` 下旧 id 缺失还会 fallback 到被禁止的 endpoint 并返回 `403`，于是 `up -d` 成功却整条 job 失败。
- 选择在 `up -d` 之后重新执行 `ps -q` 获取最新 id，而不是放宽 `docker inspect` 的错误处理或调整 proxy ACL：后者会掩盖真实失败或扩大安全面。
- rollback 的 `up` 同样可能 Recreate，因此同一刷新逻辑必须覆盖 rollback 路径，而不是只修 update 主路径。
- 明确保持 `ps -q` 多行输出（scale > 1）的既有行为，并把“一次 job 仅关注单容器实例”记为假设，避免本次修复扩散到多副本建模。
- 拒绝改动健康检查策略、compose 文件生成、候选版本计算与 UI 展示。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
