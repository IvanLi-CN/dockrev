# Dockrev Web：版本气泡 debug 信息补齐 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 用扫描摘要而非「静默跳过」暴露 manifest 查询缺口：服务端逐个 tag 拉 manifest 可能 timeout / error，不标注就无法区分「tag 少」与「查询失败」。
- trigger 不展示 `?`：占位符只表达「不知道」，却占用主展示位；改为优先 `resolvedTag`、其次 raw tag，把未知原因收进气泡。
- 移除 `标签=?`：重复且无信息量，与「事实导向文案」的方向一致。
- 明确不改推测逻辑与 updateStatus 判定：debug 信息只增加可追溯性，不改变业务判定。
- 接受 tags 多时扫描慢的现状：用摘要 + 「可能不完整」提示避免误解，而不是缩小扫描范围。
- 后续演进：`version-popover-list-toggle` 在保留摘要与复制能力的前提下改为默认折叠列表。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
