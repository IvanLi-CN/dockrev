# Dockrev：独立 Web Demo 站点（build-time 版本 + mock Inspector） 实现状态

> 当前有效规范以 `./SPEC.md` 为准；这里仅记录实现覆盖和验证事实。

## Current Status

- Lifecycle: active
- Successor: -
- Implementation: 持续演进；当前覆盖见下方记录。
- Created: 2026-11-25
- Supersedes: `docs/specs/pages-public-demo/SPEC.md`（`/demo/` 子路径方案作废）

## Tasks

- [x] build-time 版本（`buildInfo.ts`、vite define、`build-info.json`）
- [x] 独立站点构建（`--mode demo`、`dist-demo`、`edgeone.json`）
- [x] 移除 docs 站 demo 组装、404 桥与 `/demo` 链接
- [x] scene registry / share state / client-side 场景切换
- [x] Inspector 环境控制（身份/连接/延迟/主题/动效 + 高级区 + 模拟写入）
- [x] 数据规模预设 `d_volume`：`sample` 用场景自带 fixture，`realistic` 由 `mock/dockrevMockApi/fixturesVolume.ts` 叠加上 6 Stack / 25 服务 / 23 任务；stored fixture 以 `version: 3` + `volume` 作身份，切换规模时重新播种而不是复用旧快照
- [x] bootstrap 失败面与拦截断言
- [x] mock fixture 下沉到 `web/src/mock/**`
- [x] Release 驱动的 EdgeOne 发布脚本与 CI 校验
- [x] `web/e2e/demo-site.spec.ts` 与 site smoke
- [x] 发布门控与 owner 侧前提文档化
- [ ] EdgeOne 项目、域名与证书首配（owner-side）
- [ ] 视觉证据重拍为 demo 站点真 surface

## References

- `./SPEC.md`
