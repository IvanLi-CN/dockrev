# Dockrev：Update Job Docker 凭据透传桥接 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Change Log

- 2026-03-10：创建规格，冻结 `DOCKREV_DOCKER_CONFIG` 的 update-job auth bridge 范围、兼容性承诺与测试口径。
- 2026-03-10：完成 updater auth bridge、compose/docker env 透传、回归测试与部署文档同步。
- 2026-03-10：根据 review 收敛，改为仅注入 `DOCKER_CONFIG` 以避免 compose `${HOME}` 插值副作用，并补充真实 `config.json` 的 `contexts/` 元数据复制约束。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
