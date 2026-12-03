# GitHub Packages Webhook 自动注册 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 以 repo 级 webhook 为单位注册，逐 repo 创建/复用 webhook，事件仅订阅 `package`；拒绝 org-level webhook 与 GitHub App/OAuth 链路。
- 凭据只用 PAT：PAT 仅后端使用，GET 只返回掩码，PUT 的 `******` 表示不修改；后端日志/错误不得打印 PAT。
- 强制先配置 PAT：未保存 PAT 时不允许解析 profile/username 或同步 webhook，以减少“仅 public repo”弱功能带来的分支。
- 幂等采用双重判定：GitHub 现有 hooks 列表（`config.url` + 包含 `package` 的 events）加本地持久化的 `hook_id`，重复同步不产生重复 webhook。
- 冲突处理刻意保守：匹配到多个 webhook 时不自动删除，返回候选列表并由用户在 UI 确认后携带 `keep_hook_id` / `delete_hook_ids` 再次执行。
- delivery 去重：webhook 为“至少一次”投递，必须用 `X-GitHub-Delivery` 做短期去重（TTL/窗口由实现定义）。
- receiver 只做轻量校验与入队：签名失败返回 401，仅处理 `package` + `action=published`，命中后创建 `scope=all` 的 discovery job 并写入审计来源。
- 已知风险：`package.repository` 可能在 payload 中缺失，需要容错的 owner/repo 提取与合理降级；PAT 权限不足或组织策略限制导致创建失败时，UI 必须提示明确原因。
- 已拒绝：自动删除旧 webhook、后台定期自动修复配置漂移、为其他 registry 建立统一 webhook 抽象。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
