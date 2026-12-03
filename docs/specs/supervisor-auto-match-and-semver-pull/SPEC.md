# Dockrev supervisor 自动识别（labels-first + inspect fallback）与 best-effort semver tag 拉取

> 当前有效规范以本文为准；实现覆盖与当前状态见 `./IMPLEMENTATION.md`，关键演进原因见 `./HISTORY.md`。

## 背景 / 问题陈述

Dockrev 的自我升级（`/supervisor`）需要在目标宿主机上找到“正在运行的 dockrev 容器”，以便读取 compose labels 并执行 `docker compose up`。当前自动识别主要依赖 `docker ps` 输出中的 `Image` 字符串是否匹配 `DOCKREV_SUPERVISOR_TARGET_IMAGE_REPO`（repo / `repo:tag` / `repo@digest`）。

生产环境常见失败场景：

- 运行中的 dockrev 容器仍使用旧镜像（如 `0.7.5`），同时远端 `:latest` 已指向新镜像（如 `0.7.7`）；
- 旧镜像因此变为 dangling（没有 `RepoTags`/`RepoDigests`），`docker ps` 的 `Image` 字段显示为短 image id（如 `c85819d0c6dd`）；
- supervisor 误判“没有匹配容器”，要求人工配置 `DOCKREV_SUPERVISOR_TARGET_CONTAINER_ID`，自我升级卡死。

同时 dangling 也降低可观测性（镜像来源不再是明确的 `repo:tag`），并提高后续自动识别失败概率。

## 目标 / 非目标

### Goals

- supervisor 自动识别稳定：compose labels 可锁定目标容器时不受短 image id 影响；repo 匹配失败时可经 `docker inspect` 覆盖 dangling 场景；多候选保持保守。
- 更新流程 best-effort 拉取目标版本的 semver tag，避免本地镜像悬空（dangling），失败不阻断更新。

### Non-goals

- 不引入 strict 模式（pull semver 失败不算升级失败）。
- 不要求 registry 一定存在 semver tag（可能没有或无权限）。
- 不改变“更新锁定 digest”的主语义：更新仍以 digest pin 为准。

## 需求（Requirements）

### MUST

- 配置了 `DOCKREV_SUPERVISOR_TARGET_COMPOSE_PROJECT` / `...SERVICE` 时，auto-match 必须 **labels-first**：通过 compose labels 直接锁定目标容器，即使 `docker ps` 显示短 image id 也能成功。
- 未配置 compose project/service 时保留现有 repo 匹配行为；若 repo 匹配失败，必须走 **inspect fallback**：用 `docker inspect` 的 `Config.Image` 做 repo 匹配，覆盖 dangling 场景。
- 多候选时必须保守：消歧失败则要求显式配置 `DOCKREV_SUPERVISOR_TARGET_CONTAINER_ID`。
- semver tag 拉取覆盖范围：supervisor 自我升级流程 + dockrev 普通更新任务（更新任意服务）。
- 只拉“目标版本”的 semver tag（例如 `0.7.7`）；失败为 best-effort：记录 warning，但不阻断更新。

## 行为规格

### semver tag 推断来源（固定）

- 从镜像 OCI label `org.opencontainers.image.version` 读取。
- 解析规则：`trim()`；允许前缀 `v`/`V`（`v0.7.7` → `0.7.7`）；使用 `semver` 解析；若包含 build metadata（`+...`）则跳过（Docker tag 不允许 `+`）。

### semver pull 时机（固定）

- supervisor：pull 目标镜像后，best-effort pull `repo:<semver>`。
- dockrev 普通更新：对每个实际执行了更新的 service，在拿到最终 `new_image_id` 后，best-effort pull `repo:<semver>`；同一次 job 内对相同 `repo:<semver>` 去重。

### 目标解析顺序

1. 已配置 `DOCKREV_SUPERVISOR_TARGET_CONTAINER_ID` → 直接使用该容器。
2. 已配置 `TARGET_COMPOSE_PROJECT`/`TARGET_COMPOSE_SERVICE` → 按 compose labels 命中目标容器。
3. 否则按 `TARGET_IMAGE_REPO` 匹配 `docker ps` 的 `Image`。
4. 仍失败 → `docker inspect` 的 `Config.Image` repo 匹配（inspect fallback）。
5. 多候选且无法消歧 → 失败并要求显式配置容器 ID。

## 验收标准

- Given 目标容器的 `docker ps` 中 `Image` 为短 id（dangling），When supervisor resolve target，Then 仍能识别到目标容器并继续流程（不再报 “no running container matched …”）。
- Given 设置了 `DOCKREV_SUPERVISOR_TARGET_COMPOSE_PROJECT/SERVICE`，When resolve target，Then 优先按 compose labels 命中目标容器。
- Given 目标镜像带 `org.opencontainers.image.version=0.7.7` 且 registry 存在 `repo:0.7.7`，When 更新完成，Then best-effort pull 后本地 `RepoTags` 包含该 semver tag。
- Given semver tag 不存在/无权限/限流，When 更新执行，Then 更新不失败，但日志/summary 中存在 warning。

## 验证

- `cargo fmt --all -- --check`
- `cargo clippy --workspace --all-targets --all-features -- -D warnings`
- `cargo test --workspace --locked --all-features`
- 单测必须覆盖 dangling 场景（fake docker：`docker ps` 输出 image id；`docker inspect` 的 `Config.Image` 为 `repo:tag`）。

## 参考

- `crates/dockrev-supervisor/src/docker_exec.rs`
- `crates/dockrev-supervisor/src/config.rs`
- `crates/dockrev-api/src/updater.rs`
- `docs/plan/0012:update-buttons-self-upgrade/contracts/config.md`
- `docs/plan/nxjyx:supervisor-auto-match-and-semver-pull/PLAN.md`（pending delete approval）
