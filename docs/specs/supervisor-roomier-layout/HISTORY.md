# Dockrev：Supervisor 自我升级页低拥挤度重构 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-10: 创建规格，冻结四区布局、默认状态直出、history 列表化与响应式验收口径。
- 2026-03-10: 完成 Supervisor 四区重构、history 列表化、render_ui 回归测试，以及本地 `cargo test` + Chrome DevTools 多断点主题 smoke。
- 2026-03-10: 根据 review-loop 收敛离线缓存态与无 history fallback，补充 uncached offline / logs-only 回归断言，并完成 PR #160、GitHub checks 全绿与 spec 回写。
- 2026-03-10: 修复查看旧 operation 时，同一最新 op 持续追加日志不会点亮“新日志”提示的问题，并补充对应前端状态机回归断言。
- 2026-03-10: 按一档比例下调整体视觉尺度，收紧容器宽度、卡片 padding、标题字号、状态块高度与历史/日志最小高度，消除页面“像被放大”的观感。
- 2026-03-10: 基于真实 DOM 复测继续压缩 masthead/action/status/workspace 的实际块高，将桌面端 masthead/action/status 从约 278/209/509px 收紧到约 220/181/410px，确保缩小效果肉眼可感。
- 2026-03-10: 用户对“房间更松”方案仍不满意后，改为重新实现视觉骨架：切换为 command-center 风格的双区 masthead、非对称 status board 与更克制的 history/log 控制台，同时保留所有既有 DOM id、状态机与接口 contract。
- 2026-03-11: 按“日志优先”要求再次重做布局，把 workspace 提前到 status 之前，并在桌面端改为按钮首屏可见 + 日志正文首屏可见的结构；Chrome DevTools 实测 1440 宽度下 `apply` 与 `#logs` 同时位于首屏内。
- 2026-03-11: 根据日志控制台视觉反馈，下调 console 标题、摘要与正文的字号/行高，避免首屏日志区在宽屏下显得过于膨胀。
- 2026-03-11: 将 Supervisor 版本 / 仓库 / 开发者信息从 masthead 挪到页脚信息条，避免占用首屏空间。
- 2026-03-11: 继续修正布局审美问题，将 workspace 重构为“日志主舞台 + 右侧状态/历史侧栏”，并把 status panel 收敛成下方 detail inspector，避免多个大卡片生硬纵向堆叠。
- 2026-03-11: 重做页脚元信息布局，移除胶囊式块状设计，改为带顶部细分隔线的低强调信息条。
- 2026-03-11: 基于真实 DOM 对齐复盘，重构 action deck 为共享网格（target / primary / aux / hints 两行对齐），并将 history hint 收回 sidebar 内部，消除页面右漂说明与三块孤岛式控件。
- 2026-03-11: 继续修复 workspace 空洞，将 `Operation detail` 并入日志主列下方，改成 `logs + detail` 左列与 `status + history` 右列的双层网格，避免桌面端左下区域大面积留白。
- 2026-03-11: 为日志控制台加入克制型语义高亮：按行渲染 `timestamp / level / message`，并对 `INFO/WARN/ERROR`、镜像引用、digest 与 opId 做前端 token 高亮，保持既有 schema 与轮询逻辑不变。
- 2026-03-11: 在语义高亮基础上继续为 `WARN/ERROR/FATAL` 日志行增加低饱和整行底色，强化异常扫描效率，同时保持 `INFO` 行背景安静不抢眼。
- 2026-03-11: 为 `Current opId`、`Target`、`Previous` 增加内联复制按钮，支持复制成功/失败反馈，并在离线无缓存时自动禁用，优先服务排障与引用转贴。
- 2026-03-11: 将关键引用复制按钮从文字改为本地 Iconify/MDI 图标：默认 `mdi:content-copy`，复制成功后切换为成功色的 `mdi:check-bold`，避免文字按钮破坏信息密度。
- 2026-03-11: 为关键引用 icon 复制按钮补充 hover/focus tooltip；默认显示字段说明，复制成功后 tooltip 同步切换为“已复制”，与成功色勾形图标保持一致。
- 2026-03-11: 根据视觉反馈将关键引用 icon 复制按钮进一步收小一档：按钮从 `28px` 收到 `24px`，图标从 `14px` 收到 `12px`，避免在状态卡内抢占视觉主导。
- 2026-03-11: 继续细化复制反馈：复制成功时 tooltip 文本与边框同步切换为成功色，复制失败时切换为错误色，保证反馈语义与图标状态一致。
- 2026-03-11: 补充当前 Supervisor 全页截图到 spec assets，并作为 PR 视觉证据源同步到评审正文。
- 2026-03-11: 同步 main 解决 `docs/specs/README.md` 索引冲突，并修复 review-loop 指出的两处复制反馈问题：`previous.tag=unknown` 不再作为可复制/可回滚目标，`execCommand('copy')` fallback 在失败时会正确进入错误态。
- 2026-03-11: 修正离线缓存态的 `Previous` 展示：无可回滚目标时不再渲染 `- · stale` 这类伪有效值，而是回落为离线占位文案，并与复制按钮禁用状态保持一致。
- 2026-03-12: 进一步校正复制语义：当 Clipboard API 在运行时被拒绝时，会自动退回 `execCommand('copy')` fallback；`Previous` 的复制值改为与后端 rollback 一致的真实镜像引用，不再复制仅供展示的 tag/digest 文本。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
