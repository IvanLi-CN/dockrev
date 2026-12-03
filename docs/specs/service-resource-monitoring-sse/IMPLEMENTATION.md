# Dockrev：服务资源监控 实现状态

> 当前有效规范仍以 `./SPEC.md` 为准；这里记录实现覆盖、交付进度与 rollout 相关事实。

## Current Status

- Lifecycle: active
- Successor: -
- Implementation: 持续演进；当前覆盖见下方记录。
- Rollout: 本次不包含 101 Docker 恢复或生产部署。

## Service detail live-state ownership

- `useServiceDetailResourceMonitor` 是服务详情页唯一的资源状态所有者：统一加载窗口历史、合并晚到 REST 与较新的 SSE 样本、管理可见性/离线/禁用态，并为每个可见页只创建一条资源 SSE。服务详情从其它子页激活监控标签时，controller 以独立的 section activation token 后台重拉当前窗口历史并替换资源流，同时保留旧样本直到新响应受请求序号保护地提交。
- 生命周期 SSE 与当前 `serviceId`、`windowKey` 及成功的资源历史响应绑定：历史响应提供 `lastEventId` 作为回放游标，生命周期事件必须通过当前服务与 `observedAt` 窗口校验后，才会触发带 `since`/`until` 的生命周期快照读取。服务切换、窗口切换、取消和过期响应均不能写回当前投影；无窗口内游标时允许从 `afterId=0` 回放，但范围外事件会被忽略。
- 资源图表的横轴只由有效资源样本首末点决定。生命周期事件过滤到该样本域，跨边界的 availability interval 仅保留相交部分并在边界裁剪；渲染、悬浮详情和资源缺口分类共用这个受限投影，因此旧 SSE 回放不会扩展或压缩当前资源曲线。
- 资源面板将合并后的 `samples`（REST 历史 + 1 秒 SSE）与仅来自成功 REST 历史响应的 `historySamples` 分开保存。曲线、横轴、当前值和悬浮详情继续使用合并样本；监控采样缺口只使用当前横轴域内的历史样本计算，因此实时 SSE 不会改变历史 cadence 或制造伪缺口。服务/窗口切换、重试、禁用、离线和过期请求会同步清理或保护两份状态。
- 顶部摘要在概览、监控和其它详情子页共享 controller 的 1 小时实时快照；受控 `ServiceResourcePanel` 使用同一快照，短窗口显示实时点，`7d`/`30d` 保留聚合历史。
- Storybook mock 覆盖历史末点与 SSE tick 分离、顶部/面板同步、长窗口隔离、隐藏页暂停与前台 snapshot 恢复，以及离线/禁用态不建连接。`TabNavigation` 还覆盖概览/备份到监控标签的重复激活：每次激活增加一次 history 请求和资源 SSE 建连，关闭旧流后保持一个活跃流。前端从 `hidden` 恢复到 `visible` 时会复用 `historyReloadTick` 回补当前窗口历史；非 `1h` 窗口同时回补 `1h` 摘要，随后由既有 SSE 继续实时追加，不改变服务端采样或事件契约。

## Coverage / rollout summary

- 普通命令 runner 在超时 future 被丢弃时终止子进程，避免 `docker ps` 等阻塞命令残留。
- 应用启动时只创建一个 Docker Engine client，并注入实时 SSE 与历史采样链路。
- 共享 client 实现 4 请求全局上限、连续两次可恢复失败熔断、5 秒至 60 秒退避和单半开探测；探测取消会安全地回到打开状态。
- 单一 `ResourceSamplingCoordinator` 驱动历史周期，并以项目级 in-flight/cache 让活跃 SSE 复用同一次采集；每个历史周期只调用一次容器发现。
- Docker stats 使用 `stream=false&one-shot=true`，CPU 以同容器 ID 的前次原始计数计算；首样本为 `0`。基线保留窗口覆盖最长 300 秒 cadence，缺少 `system_cpu_usage` 的响应不安装基线。单项目 SSE 过滤发现只清理该项目的失效基线，全局发现会同步回收已删除项目的旧基线。协调器同步驱逐过期且非进行中的项目状态，单项目 SSE 继续通过 Compose label 过滤发现容器；拥有采集的 future 被取消时由 guard 清理 `in-flight` 并唤醒等待者，监控禁用期间将已开始的采集标记为失效并向等待者传播错误，不回填缓存。
- 原始样本固定保留 24 小时；独立 GC 任务在启动后与每分钟最多完成 10 个 10,000 行批次并在批间让出执行权，不执行自动 `VACUUM`，不阻塞历史采样主循环。
- 指标持久化由独立的 `MetricsStore` 负责：`metrics.sqlite3` 持有 raw/latest/rollups，主库仅持有业务状态和迁移状态。首次启动复制旧表并用有序行哈希与行数校验后才切换；导入 raw 记录稳定签名，GC 在清理 legacy raw 前记录墓碑。latest 以来源标记区分导入投影、运行时采样和无来源的旧行，恢复时重建并验证导入投影，但保留更新鲜的运行时值与未知旧行；迟到的 raw 会同步更新当前 native latest 的前驱计数，避免首页速率使用过期基线。rollup 的行级完整性指纹与当前/受信行数元数据让已验证重启只做类型感知读校验，浮点 JSON 序列化差异不再误报；只有内容校验通过且两个计数器一致但落后于实际表时，才修复派生行数元数据，缺失或篡改仍重建/阻断；行数由写入触发器增量维护，采样与 GC 不扫描整个 rollup 表。源 raw 修订变化时，迁移在清空旧 legacy raw 前记录其桶集合并重建这些桶，因此已从源删除的 legacy 历史不会遗留在长窗口响应中，同时不触碰没有 legacy 来源的 native 长窗口桶。旧文件升级时从已留存桶补写指纹，不依赖已过期 raw 重建长窗口桶。因此派生读模型损坏、陈旧或回退的导入 latest 可恢复，不复活已清理旧行，也不删除超出 raw 留存期的 active latest 或长窗口桶；采样周期对所有成功项目只提交一次指标事务。
- 迁移 manifest 同时记录 legacy raw 与 latest 的源计数/哈希、raw 最大 id 及源变更 revision。主库的 source revision 仅在旧指标表变更时递增，所以健康重启避免 raw、rollup 和墓碑全表扫描；指标库 target revision 只有在与受信 revision 不一致时才触发深度恢复。GC 墓碑另有活动 count/双校验和与受信快照，运行时 raw/latest 另以增量行数受信快照保护；未受信 native 数据不得猜测修复。深度恢复先比对快照再交叉验证墓碑仍对应主库源行；source latest 变化保留已验证墓碑，source raw 在已裁剪 legacy raw 后变化仅在目标仍保留 legacy raw 时阻断启动，legacy raw 全部退役且长期 rollup 可验证时保留现有读模型。任何已裁剪 native 或 legacy raw 后无法证明完整的长窗口桶同样阻断启动而非标记为可信。旧 manifest 缺少新字段时按未完成迁移处理。
- 全局更新跟踪和概览的 compact jobs 路径经 SQLite JSON 投影只读取派生字段，不把完整 `summary_json` 选入 Rust；兼容的默认 jobs 路径仍读取原始 summary。
- 资源历史短窗口保持原始样本契约，`7d` 与 `30d` 从 1 分钟或 5 分钟读模型返回均值主线及对齐峰值。首页和资源概览并行读取指标库与主库的 query-only 读模型，在 Rust 内按 service id 合并并过滤孤儿指标；镜像快照由启动预热、30 分钟后台协调器与显式操作刷新，GET 不排队工作。
- 长窗口 rollup 查询按 `(service_id, resolution_seconds, bucket_start)` 复合索引读取并按桶起点排序。为保持既有“`bucket_end >= cutoff`”边界，Rust 将 cutoff 转为 `bucket_start >= ceil(cutoff - resolution)`；整秒 cutoff 保留恰好结束于 cutoff 的前导桶，带小数秒 cutoff 排除已经结束的桶，避免过期索引路径和临时排序。
- 监控的 SSE、数据库 schema 与设置 wire shape 保持兼容；REST 资源历史和 Overview 聚合新增 `7d`/`30d` 窗口，前端资源面板提供相应控制项。控制面退化时允许当前样本缺失并由后续 cadence 自动恢复。

## Remaining Gaps

- 合并与部署后，需要单独授权的 101 运行时恢复和只读验收。

## Related Changes

- `crates/dockrev-api/src/runner.rs`
- `crates/dockrev-api/src/docker_engine.rs`
- `crates/dockrev-api/src/resource_usage.rs`
- `crates/dockrev-api/src/main.rs`

## References

- `./SPEC.md`
- `./HISTORY.md`
