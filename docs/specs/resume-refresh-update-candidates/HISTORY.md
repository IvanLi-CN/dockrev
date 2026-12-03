# Dockrev：标签页恢复后自动补拉更新候选 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-14: 创建规格，冻结恢复补拉范围、接口与验收标准。
- 2026-03-14: 完成共享 resume-refresh hook 与页面接入，并补充控制层时序测试。
- 2026-03-14: `cd web && bun test`、`cd web && bun run lint`、`cd web && bun run build` 通过；浏览器 smoke 仍待补证。
- 2026-03-14: 按 review 反馈补上 `pageshow.persisted` 过滤，并为 Overview / Services / ServiceDetail 的 refresh 增加 request-id 保护，避免旧请求回写覆盖新结果。
- 2026-03-14: 继续按 review 反馈收敛重叠 refresh 语义：允许旧成功结果在新请求失败时兜底落盘，并让 ServiceDetail 的 resume refresh 走完整 `refresh()`，同步 settings / rules 与详情卡片数据。
- 2026-03-14: 调整 refresh 提交时序，恢复各数据面的独立落盘顺序：Overview 的 jobs/projects、Services 的 active/archived 列表、以及 ServiceDetail 的 stack 与 settings/rules 不再互相阻塞。
- 2026-03-14: 把 Overview / Services / ServiceDetail 的全量 refresh 入口统一收口到共享仲裁器，保证首屏、恢复可见、手动刷新与任务结算触发的全量刷新共享同一套 in-flight/排队规则。
- 2026-03-14: ServiceDetail 拆分“全量刷新根结果”和“stack-only 局部刷新”的代际保护，避免任务结算触发的 `refreshStackOnly()` 把正在进行的完整详情刷新错误判定为过期。
- 2026-03-15: 使用 `chrome-devtools` + 当前 worktree 本地 dev/mock 服务完成真实浏览器 smoke：Overview 从 `v1.1.0` 自动补拉到 `v1.2.0`，Services 保留搜索词 `api` 并更新最近扫描时间，ServiceDetail 在恢复后同步到最新 settings / rules 状态。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
