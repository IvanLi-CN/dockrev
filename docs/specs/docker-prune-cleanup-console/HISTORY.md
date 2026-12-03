# Dockrev：Docker Prune 清理控制台 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-29：创建规格，冻结 cleanup preset、scope、confirm 与 stale fingerprint 契约。
- 2026-03-29：完成 cleanup console 实装、Storybook 场景、视觉证据与 contract 同步。
- 2026-04-04：将清理页“服务器状态”摘要区压缩为更紧凑的信息密度，并把 preset tabs 内联进清理规则标题区，减少首屏纵向空白。
- 2026-04-28：补充服务器磁盘已使用/总容量展示，明确候选百分比语义，并修正未知大小资源的空轨道展示。
- 2026-07-07：新增 cleanup scan-runs SSE 流式重扫契约，页面重扫期间使用旧 snapshot 弱加载态并按 partial 事件渐进替换。
- Cleanup confirm/apply 使用固定 300 秒 freshness；confirm 轮询提供可见、可重试的状态栏与稳定短按钮标签，worker 失败终态不再无限 pending。
- 2026-10-04：镜像估算改为 Docker 独占空间并版本化失效旧快照；确认清理对话框增加资源类型折叠小计。
- Mock-only cleanup pending/failed scenarios retain the 1200-line installer budget without changing the API or confirmation flow.
- 2026-11-25：交互合同由 `cleanup-snapshot-first-interaction` 接管：快照优先加载、即时发现态弹窗、前台自动刷新与扫描期间 apply 准入；本规格原先的强制 confirm-scan 与扫描期间等待规则被替换。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
