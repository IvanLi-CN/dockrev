# Dockrev：Docker/Compose 更新管理器 演进历史

> 记录影响长期行为的决策原因；规范正文仍以 `./SPEC.md` 为准。

## Decision Trace

- “检查（detect）”与“执行（apply）”分离：检查只产生候选版本与更新计划，执行负责变更、等待、回滚与审计；这样避免扫描与变更耦合，也让“只检查”的 webhook 触发成为天然能力。
- digest 是回滚与审计的唯一基准，而非 tag：tag 可变而 digest 可复现，因此 UI 必须同时展示更新前/后 digest。
- MVP 以“显式注册 stack”为主路径（提供 `composeFiles` / `envFile` 容器内绝对路径），自动发现（Docker labels 或扫描目录）延后，以收敛不同部署方式下路径/服务映射差异。
- 更新执行以 Compose CLI 为主（默认 `docker-compose`，可切到 `docker compose`），healthcheck 观测走 Docker Engine：compose 负责变更，engine 负责观测。
- 无 healthcheck 的容器默认允许更新但不自动回滚（仍记录 digest 与告警），因为缺少可判定信号时自动回滚可能把可用版本换成不可用版本。
- 备份作为可配置的更新前置步骤，默认启用且 fail-closed：备份失败（非跳过）阻止更新，避免“无备份的不可逆变更”。
- 体积阈值（默认 `100MiB`）只作用于 inherit（?）目标；force（☑）目标不受阈值限制但仍记录体积与耗时，skip（☐）目标强制不备份——三态设计用于表达“服务级意图”而不牺牲系统级默认。
- 备份默认每个 stack 仅保留 1 份，并在更新成功且稳定 1 小时后删除；稳定窗口的判定：有 healthcheck 为持续 healthy，无 healthcheck 为持续 running 且 1 小时内未重启/退出。
- 忽略规则支持 tag（精确/前缀/regex）与 semver 范围；被忽略项不产生“可更新”提示但保留可追溯记录，避免“消失即失联”。
- 鉴权选择 Forward Header 单用户模式（默认 `X-Forwarded-User`，开发模式可跳过，header 名可用环境变量覆盖），不引入多用户权限模型。
- 未决/保留问题：
  - bind mounts 的体积检测与备份性能（`du` 扫描可能较慢）是否需要可配置超时/采样策略。
  - “同级别提示”的精确定义（仅 semver minor 变化，还是更通用的“数值段提升”）尚未冻结。
  - URL/registry 差异导致的扫描不稳定需缓存与退避，属实现层策略而非契约。
- 后续事实：Web UI 按 mockups 对齐后验收（2026-01-19），Jobs 审计字段与 webhook 实际执行能力随后补齐；Storybook（`storybook-theme-switching`）在本计划之后引入，本计划原有的“未引入 Storybook”表述不再是当前事实。

## References

- `./SPEC.md`
- `./IMPLEMENTATION.md`
