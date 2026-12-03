# CI/CD：修复 GHCR 镜像 `dockrev` 主程序不可执行 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 根因方向：`actions/download-artifact` 获取 `dist/ci/docker/*/dockrev*` 时可能丢失可执行位，而 `runtime-prebuilt` 直接 COPY 会把缺失的 mode 原样带入镜像。
- 采用“双保险”修复：Dockerfile 侧强制权限，Release 侧补齐并 `test -x`，再加 push 前的镜像运行 smoke test；只修一侧会在其他发布路径/本地构建复用 `runtime-prebuilt` 时复发，或无法及时暴露“镜像不可启动”。
- 保留 `CMD ["/usr/local/bin/dockrev"]` 而不强制改为 `ENTRYPOINT`，以最小化行为变化。
- 不采用运行时修权限方案（如 compose 内 `cp && chmod +x && exec`），要求镜像自洽；生产侧 workaround 的移除留作后续运维变更。
- 多架构发布（`linux/amd64,linux/arm64`）保持不回退，smoke test 至少覆盖 `linux/amd64`。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
