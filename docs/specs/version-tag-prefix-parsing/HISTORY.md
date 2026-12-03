# Dockrev API：解析带后缀的数字 tag（15-alpine 等） 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 选择“数字前缀 + coercion”而不是为每种后缀维护白名单：后缀生态不可穷举，前缀数字已足够用于排序与推断。
- 严格 semver 优先保留 prerelease/build 语义，仅在其失败后走前缀解析，避免削弱原有精度。
- 明确不解析 `5.1.4_v2.0.11` 的双版本语义：只取前缀，宁可粗略也不引入不可解释的规则。
- 预期副作用：更多 tag 变为可比较版本，UI 状态分布会变化（从“需确认”改为可比较状态），这是有意为之。
- 后续：候选选择后来被 `docs/specs/same-tag-digest-only-updates/SPEC.md` 改为同 tag digest-only，解析能力仅服务于版本识别/展示与推断。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
