# 公开导航页 主题历史

> 这里记录主题局部生命周期、替换、兼容性与必要背景；完整 ADR 取舍保留在 `docs/adr/`。

## Lifecycle / Compatibility

- 2026-12-17：新增本主题，生命周期为 `active`；同日完成本地实现与验证，尚未部署到生产实例。
- 现行兼容事实：`/` 原为认证后的 Overview 控制台；本主题将其规范地址迁至 `/overview`，`/` 改为所有访问者可见的公开导航页。

## Replacements / Background

- 需求质询确认公开导航页不是现有 Overview 的公开化，而是独立页面；它只展示公开条目、分类、简化公开状态、命令面板、主题切换与账号区。
- 管理员不再被排除在公开页之外，也不会被自动重定向；管理员从账号区手动进入 `/overview`。这取代了早期“管理员不访问公开页”的设想。
- 公开可见性不新增管理界面或服务端写接口，改由 Compose 标签 `homepage.public=true` 显式声明，默认隐藏。
- 公开状态严格复用可观测运行态 `running | stopped | partial | unknown`，不引入 `failed`。

## Related Changes

- 决策记录：[ADR 0026](../../adr/0026-public-navigation-page.md)、[ADR 0027](../../adr/0027-public-visibility-compose-label.md)。
- 需求合同：[SPEC.md](./SPEC.md)。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
