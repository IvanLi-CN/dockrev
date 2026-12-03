# Dockrev `/supervisor` 路由防呆（兜底页 + API 不可吞）演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 选择“主服务显式拒绝 + 兜底页”的防呆方案，而不是“自动探测反代是否正确”：前者零额外机制即可让误配自曝，后者会引入探测副作用与误判面。
- supervisor API 路径返回 `502` + JSON（而非 404/200 空响应）：让前端探测与 curl 排障能明确区分“服务未映射”与“接口不存在”。
- base 根路径返回 HTML 兜底页并区分 Dockrev 主服务与 supervisor：避免用户看到主 Web 误以为 supervisor 正常。
- base path 不硬编码 `/supervisor/`，需从 `DOCKREV_SELF_UPGRADE_URL` 提取同域 path：该配置可能改为其它路径或绝对 URL。
- 明确不修改 supervisor 功能/接口，也不代替运维生成反代配置：本规范只提供可行动指引。
- 文案要求同时给出 curl 验证示例与相关环境变量提示，降低“知道错了但不知道怎么修”的排障成本。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
