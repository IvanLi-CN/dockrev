# Dockrev supervisor 自动识别（labels-first + inspect fallback）与 best-effort semver tag 拉取 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- 根因：运行中容器使用旧镜像时，`:latest` 漂移会让旧镜像变为 dangling，`docker ps` 的 `Image` 退化为短 image id，repo 字符串匹配必然失败。
- 因此 compose project/service 已配置时采用 labels-first：compose labels 是运行态身份，不依赖镜像 tag 可读性。
- 未配置 compose 身份时保留 repo 匹配，并新增 `docker inspect` 的 `Config.Image` fallback：覆盖 dangling 场景而不改变既有默认语义。
- 多候选保持保守，消歧失败要求显式 `DOCKREV_SUPERVISOR_TARGET_CONTAINER_ID`：误选目标容器会触发错误的 `docker compose up`。
- semver tag 拉取定位为 best-effort：registry 可能没有该 tag、无权限或限流；把它做成 strict 会把“更新已成功”误判为失败，因此只记 warning。
- semver 版本只从 OCI label `org.opencontainers.image.version` 推断，并跳过含 build metadata 的值：Docker tag 不允许 `+`，无法对应可拉取的 tag。
- 拉取时机固定在“目标镜像 pull 之后 / 更新拿到最终 `new_image_id` 之后”，并在同一 job 内按 `repo:<semver>` 去重：避免无效重复拉取。
- 不改变“更新以 digest pin 为准”的主语义：semver tag 仅用于避免本地镜像悬空与提升可观测性。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
