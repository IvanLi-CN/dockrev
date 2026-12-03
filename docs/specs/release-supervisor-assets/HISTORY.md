# CI/CD：GitHub Release 追加发布 dockrev-supervisor 二进制包 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 选择“在 GitHub Release Assets 追加 `dockrev-supervisor_*`”，而不是拆分独立镜像或独立仓库：宿主机直跑用户只缺可下载二进制，交付拓扑无需改动。
- 保持 GHCR“单镜像 + 双可执行文件”策略不变：镜像内 `/usr/local/bin/dockrev` 与 `/usr/local/bin/dockrev-supervisor` 同时存在，新增能力只作用于 Release assets 维度。
- 发布矩阵与 `dockrev` 严格一致（`linux` × `amd64/arm64` × `gnu/musl`），且不新增 Windows/macOS 发行包：避免扩大支持面与产物矩阵。
- 版本口径显式化：`dockrev-supervisor` 与 `dockrev` 版本完全一致（同一 tag），不设独立版本线。
- 契约先行：先冻结文件名规则、tar 内容布局（顶层单个可执行文件）与 checksum 输出格式，再改 workflow；checksum 复用现有 `dockrev_*` 的同一工具与格式。
- 失败策略：镜像 push 成功但 Release upload 失败时，workflow 直接失败并给出明确重试指引，不引入“自动回滚镜像”——发布失败的可恢复性优先于自动回滚复杂度。
- 风险与代价：assets 数量翻倍（体积与上传耗时增加），可能提高 Release job 失败概率；因此增加打包后自校验（解包 + 文件存在 + sha256），让失败在 upload 前暴露，并要求 workflow 幂等、可重跑。
- 未决问题：None（计划内无开放决策）。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
