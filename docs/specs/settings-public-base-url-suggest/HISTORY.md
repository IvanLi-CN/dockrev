# Dockrev：Settings 空 Public Base URL 当前地址建议气泡 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-07: 新建规格并冻结“空 Public Base URL 当前地址建议气泡”的交互口径。
- 2026-03-07: 完成 Settings inline suggestion bubble、localStorage 拒绝偏好与 Storybook 场景；`bun run --cwd web lint`、`build`、`build-storybook`、`test-storybook` 通过。
- 2026-03-07: 根据复查补充 base path 保留逻辑与纯函数测试，避免在 `/base/settings/` 场景下错误建议到设置页子路径。
- 2026-03-07: 进一步覆盖 hash-routing 场景，确保 `/#/settings` 也能结合当前页面 pathname 保留部署 base path。
- 2026-03-07: 收紧 page pathname 文件段识别，仅把 `index.html` / `iframe.html` 视为文件名，避免带点号的部署目录被误裁剪。
- 2026-03-07: 根据视觉反馈将建议气泡改为悬浮定位，避免显示时撑开 Settings 布局。
- 2026-03-07: 进一步对齐项目现有 bubble 语法，补上箭头与更接近通知测试气泡的视觉锚点。
- 2026-03-07: 根据最新视觉反馈收紧为单行气泡布局，保持文案与按钮同排，必要时对 URL 做省略。
- 2026-03-07: 根据最新定位反馈将建议气泡改为相对输入框右对齐，并把尾巴固定到更贴近项目原生 bubble 的右侧锚点。
- 2026-03-07: 检查移动端 DOM 后确认旧的 `.settingsInlineSuggestionActions { width: 100% }` 媒体查询导致文案宽度被压到 0；移除该覆盖并更新 Desktop / Mobile 验收截图。
- 2026-03-08: 为 PR 正文补充固定 `Visual Evidence (PR)` 证据区，提供 1280 桌面图与移动端图作为远端渲染来源。
- 2026-03-07: 记录快车道交付分支与 PR #145，规格与实现保持同步。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
