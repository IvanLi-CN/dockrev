# Dockrev：版本发现时间线联动 GitHub Releases 抽屉 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-04-07: 创建规格，冻结 discovery timeline -> GitHub Releases drawer 的范围、接口契约、URL 状态与 locate window 规则。
- 2026-04-07: 将前端承载容器切换为 shadcn/ui `Drawer`（Vaul, `direction=\"right\"`），保持 URL 状态、定位逻辑与错误态契约不变。
- 2026-04-09: 补齐 locate 目标页预加载失败时的错误降级，完成全量回归与本地 review-loop 收敛。
- 2026-04-10: 根据 owner 回归反馈，撤销“badge 直接打开 Releases 抽屉”的前端交互；恢复单一时间线入口，并把 GitHub Releases 打开职责收窄为时间线版本项跳转。
- 2026-04-10: 刷新 Services 时间线联动抽屉的视觉证据，并将资产引用统一收口到 repo 内相对路径。
- 2026-07-12: 扩展同一抽屉的入口到服务更新记录中带可靠目标 tag 的操作；不恢复 badge 直开，也不新增并行 viewer。
- 2026-07-17: 将“定位当前版本”切换为统一 `release-notes/locate` 后端锚点窗口；抽屉首屏不再依赖前端线性翻页扫描旧版本。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
