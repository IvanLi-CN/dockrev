# ADR 0025: 认证方案必须显式声明，且每次只启用一种

## Status

Accepted for implementation.

## Context

Dockrev 目前只有一条鉴权路径：信任入口代理注入的 `DOCKREV_AUTH_FORWARD_HEADER_NAME`（默认 `X-Forwarded-User`）与 `DOCKREV_AUTH_GROUP_HEADER_NAME`（默认 `Remote-Groups`），按单值允许名单 `DOCKREV_AUTH_ALLOWED_USER` / `DOCKREV_AUTH_ALLOWED_GROUP` 判定。没有 OIDC 依赖、没有登录页、没有会话、没有登出。

"接受哪些方案"这个决策从未存在过：存在的方案就是唯一被实现的方案。而"完全公开"唯一的实现方式是 `DOCKREV_AUTH_ALLOW_ANONYMOUS_IN_DEV` 的默认值 `true` 加上不配置允许名单——一个静默默认值，而不是声明。部署者无法从配置读出"这个实例接受什么"，只能从代码读出。

ADR 0023 已经固定了产品语义：鉴权只有"已授权"与"未授权"两态，没有角色层级，未授权的后果是全部功能不可用。本决策不改变这条语义，只改变身份从哪里来，以及"接受什么"怎么说清楚。

## Decision

### 方案选择

1. `DOCKREV_AUTH_MODE` 是必填变量，取值为 `forward`、`oidc`、`public` 之一。未设置或取值非法时进程启动失败，报错一次写全变量名、合法取值与迁移动作。
2. 一次部署只启用一种**认证方案**。不做共存、不做并集、不做定序；一个请求只走一条身份来源。
3. `public` 只能由该变量显式选择；不得由任何缺省值产生。

### 身份断言与允许名单

4. `DOCKREV_AUTH_ALLOWED_USER` 与 `DOCKREV_AUTH_ALLOWED_GROUP` 被两种方案复用：两者都表达"允许的身份"，与身份来源无关，各仍是单值。
5. `oidc` 下身份断言来自身份提供方签发的 claim：用户名 claim 由 `DOCKREV_AUTH_OIDC_USER_CLAIM` 指定（默认 `preferred_username`），组 claim 由 `DOCKREV_AUTH_OIDC_GROUPS_CLAIM` 指定（默认 `groups`）。
6. 多名**管理员**通过组表达；命名单个管理员通过用户名表达。不引入逗号列表。
7. `forward` 下仍只读请求头；`DOCKREV_AUTH_FORWARD_HEADER_NAME` 与 `DOCKREV_AUTH_GROUP_HEADER_NAME` 保留，只在 `forward` 下有意义。
8. `oidc` 下必须至少配置一项允许名单，否则启动失败。没有它，身份提供方确认了访问者也永远无法通过判定，实例会稳定地拒绝所有人，而控制台仍提供登录入口——一个只会循环的配置错误。

### 公开与开发旁路

9. `DOCKREV_AUTH_ALLOW_ANONYMOUS_IN_DEV` 保留，默认值从 `true` 改为 `false`，且只在 `MODE=forward` 下生效。文档把它写成开发期逃生口，不是可部署的鉴权路径。
10. 开发期无鉴权启动由根 `package.json` 的 `api:dev` 脚本承担，它设置 `DOCKREV_AUTH_MODE=public`，不使用匿名旁路。

### OIDC

11. 配置面为 `DOCKREV_AUTH_OIDC_ISSUER`（走 discovery）、`_CLIENT_ID`、`_CLIENT_SECRET`、`_REDIRECT_URL`（必填）。scope 为 `openid profile email`，配置了允许组时再加 `groups`。
12. 回调地址不从实例公开地址推导：公开地址存在数据库设置里，首次启动为空，推导失败的表现是身份提供方侧 `redirect_uri` 不匹配。

### 登录会话

13. 会话由 Dockrev 自身持有，存于主 SQLite 的 `auth_sessions` 表；令牌只存 SHA-256 摘要，明文仅出现在 Cookie 中。登录流程另带一个浏览器限定的 `dockrev_login_state` Cookie（`Path=/api/auth`，10 分钟有效）：回调必须带回相同取值，否则返回 `400 oidc_login_state_mismatch`——被抓取的 `(code, state)` 不能用来在别人的浏览器里安装攻击者的身份。登录入口接受 `?switch=1`，此时授权请求追加 `prompt=login` 与 `max_age=0`：登出只结束 Dockrev 自己的会话，换账号必须由身份提供方重新确认，否则同一主体会被静默签回。
14. Cookie 为 `HttpOnly; Secure; SameSite=Lax`；绝对有效期 7 天，空闲 12 小时失效，滑动续期；登出删除记录并清除 Cookie。
15. 服务重启不使会话失效。自升级期间 Dockrev 正在重启，清空会话会让 supervisor 控制台在最需要它的窗口里拒人。

### 结论与阻断

16. "已认证但不是管理员"是独立结论：`403`，`code` 为 `forbidden`，`reason` 为 `authz_not_administrator`。它与 `401 auth_required` 严格区分，但共用同一套全局阻断链路。
17. 前端只阻断 `401 auth_required` 与 `403 forbidden` 两种结论；其余错误仍是页面级错误。

### Supervisor

18. `MODE=oidc` 下 supervisor 只读打开同一个 SQLite 验证会话；`MODE=forward` 下行为不变，仍只读请求头。会话记录里的 issuer 必须与 `DOCKREV_AUTH_OIDC_ISSUER` 一致，所以该变量在 supervisor 同样必填；`DOCKREV_DB_PATH` 也必须显式给出，容器内的默认路径不是 API 写入的那份文件。缺任一项都启动失败，而不是起来之后对所有会话报错。supervisor 不回调 API 验证：自升级时 API 正在重启。

### 自检

19. 两项鉴权检查改为方案无关的 id（`core.auth_authorization_config`、`core.auth_request_authorization`），行为不变，仍 `required: false`，不会把实例判成核心故障。不为"代理头被无条件信任"新增状态或开关：声明 `forward` 本身就是信任声明。

### 契约变更定级

20. `version-impact-record` 新增 `runtime-config` 契约类目；本次变更在该类目下记为 `major`，因为 `DOCKREV_AUTH_MODE` 必填使所有已部署实例升级后不改配置就无法启动。实际版本号仍由 release `target` 决定。

## Considered Options

- **`forward` 与 `oidc` 共存，任一命中即通过**。这会让携带代理头的请求永不进入 OIDC 登录流程，"共存"实际退化为"代理优先"；同时为"代理头无条件信任"引入第二套需要解释的语义。放弃。
- **签名 Cookie（HMAC）替代服务端会话**。无需共享存储，但撤销只能等过期，与"可即时踢下线"矛盾；且会话必须跨重启存活。放弃。
- **Supervisor 回调 API 验证会话**。自升级时 API 正在重启，恰好是最需要可达性的场景。放弃。
- **由实例公开地址推导 `redirect_uri`**。少填一个变量，换来一个需要读身份提供方日志才能定位的远程失败。放弃。
- **移除 `DOCKREV_AUTH_ALLOW_ANONYMOUS_IN_DEV`**。`MODE=public` 已覆盖其全部用途；保留它是为了不打断既有的开发习惯，代价是文档必须明确它只在 `forward` 下、且默认关闭。
- **为自检引入 `Warn` 状态**。为一句运维提示扩一个跨端枚举，且违反 ADR 0016"配置问题不上升为全站结论"的划线。放弃。
- **OIDC 另开一套允许名单变量**。会造出两个都叫"管理员"的配置面，且让"哪个赢"成为新问题。放弃。

## Consequences

- 已有部署升级后必须设置 `DOCKREV_AUTH_MODE`，否则不启动。这是本 ADR 最直接的破坏面。
- `DOCKREV_AUTH_ALLOWED_*` 的语义与取值不变，是本次改造中唯一不需要迁移的部分。
- 允许名单仍为单值：需要多名管理员时必须依赖身份提供方下发组；身份提供方不下发组 claim 时，只有用户名那一项能命中。
- supervisor 新增 `rusqlite` 依赖并绑定 `auth_sessions` 表结构，两份二进制共享一张表；列集必须保持最小。
- 前端多处写死 "Forward Auth" 的文案（身份来源标签、未授权页说明、设置页卡片）必须改为随方案变化，否则 `MODE=oidc` 或 `MODE=public` 下界面在说谎。
- `deploy/docker-compose.yml` 那套本地拓扑前面没有身份提供方，所以它的 mode 与匿名旁路都写成可覆盖的插值（默认 `forward` + `false`），把本地可用性变成显式选择而不是隐式默认。
- 会话记录的身份提供方必须与当前配置一致：把 `DOCKREV_AUTH_OIDC_ISSUER` 指向另一个提供方后，旧会话在下一次请求即失效，而不是继续有效到其生命周期结束。

## Verification

- 未设置 `DOCKREV_AUTH_MODE` 时进程启动失败，报错包含变量名与三个合法取值。
- `MODE=forward`：命中允许用户或组的请求返回 200；没有身份时 `401 auth_required`，身份已确认但不在名单内时 `403 forbidden`。
- `MODE=oidc`：未带会话的请求 `401`；完成一次登录后同一浏览器可用；认证成功但不在名单内的身份 `403 forbidden`；登出后立即 `401`。
- `MODE=public`：任意请求可用，`/api/settings` 的 `authorizationMode` 为 `public_mode`，顶栏显示来源为公开模式。
- `MODE=oidc` 下重启 Dockrev 后既有会话仍有效；自升级期间 supervisor 页面可达且鉴权结论与 API 一致。
- `MODE=oidc` 未配置允许名单或 `DOCKREV_AUTH_OIDC_ISSUER` 时启动失败，报错指出缺少的变量；API 与 supervisor 都如此，supervisor 还要求显式的 `DOCKREV_DB_PATH`。
- 一次登录换取会话的 token 请求用标准 Base64 携带客户端凭据；严格实现的 token 端点可以接受。
- 没有 `dockrev_login_state` Cookie、或它与回调 `state` 不一致的请求返回 `400`，且不消耗授权码。
- `403` 阻断页的「登出并更换账号」先调用登出，再以 `?switch=1` 重新登录；授权请求带上 `prompt=login` 与 `max_age=0`。
- 前端对 `401 auth_required` 与 `403 forbidden` 都渲染阻断页，且文案随方案变化。

## References

- [ADR 0016: 服务端自检](./0016-server-owned-self-checks.md)
- [ADR 0023: Web Demo 模拟身份必须复用产品鉴权语义](./0023-demo-identity-follows-product-authz.md)
- [术语表](../../GLOSSARY.md)
