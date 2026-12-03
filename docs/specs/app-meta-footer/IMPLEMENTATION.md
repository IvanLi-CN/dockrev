# Dockrev Web：应用元信息页脚 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: archived
- Implementation: 侧边栏页脚 app meta 已交付（PR #52），覆盖版本读取与失败降级、仓库/开发者外链；Storybook mock 已补齐，计划记录的手工与最小检查项均已完成。
- Legacy source: `docs/plan/838ry:app-meta-footer/PLAN.md`（pending delete approval）
- Successor: -

## Coverage / rollout summary

- 新增 app meta 展示区（版本 / 开源仓库 / 开发者），固定于侧边栏底部页脚。
- 接入 `GET /api/version`：成功展示返回值，失败展示 `-`，不阻塞其他页面功能。
- 仓库地址与开发者信息为可点击外链（新标签页打开）。
- Storybook：mock `/api/version` 响应，stories 可正常运行。
- 计划里程碑 M1–M3（UI 展示区 / API 接入 / Storybook mock）均已勾选。
- 验证口径：Web lint / typecheck / test 最小集合 + Storybook / 本地手工检查；计划未记录具体命令输出。

## References

- `./SPEC.md`
- `docs/plan/838ry:app-meta-footer/PLAN.md`
