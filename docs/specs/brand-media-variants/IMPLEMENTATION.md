# Dockrev 品牌媒体主题与比例实现状态

> 当前有效规范仍以 `./SPEC.md` 为准；这里记录实现覆盖与 rollout 相关事实。

## Current Status

- Lifecycle: active
- Successor: -
- Implementation: 持续演进；当前覆盖见下方记录。
- Catalog note: 四资产合同已建立；两个海报变体已交付。

## Coverage / rollout summary

- 品牌生成脚本从暗色 4:5 母版逐像素生成亮色变体，再按原尺寸复制已校验的主题媒体资产，避免拉伸为旧的 2:3 交付尺寸。
- 旧的无主题后缀海报将继续作为暗色交付物的兼容副本。

## Remaining Gaps

- 生成并接入亮色和暗色 2:1 社交图。
- 在明确默认主题后迁移无主题后缀的社交图消费者。

## Related Changes

- `docs/branding/generate_brand_assets.py`
- `docs/branding/recolor_product_poster.py`
- `docs/branding/generated/dockrev-product-poster-dark-imagegen-candidate.png`
- `docs/branding/generated/dockrev-product-poster-light-imagegen-candidate.png`（仅保留生成溯源，不作为交付源）

## 验收清单（Acceptance checklist）

- [x] 核心路径的长期行为已被明确描述。
- [x] 关键边界/错误场景已被覆盖。
- [x] 涉及的接口/契约已明确为 `None`。
- [x] 相关验收条件已经可以用于实现与 review 对齐。

## Related PRs

- [#301](https://github.com/IvanLi-CN/dockrev/pull/301)

## References

- `./SPEC.md`
- `./HISTORY.md`

## Visual Evidence

- `./assets/dockrev-product-poster-dark.png`
- `./assets/dockrev-product-poster-light.png`
