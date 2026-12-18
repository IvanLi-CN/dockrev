# Dockrev：公开导航页

> 本文是公开导航页、公开可见性与控制台路由边界的长期需求合同。实现覆盖见 `./IMPLEMENTATION.md`，主题生命周期与决策背景见 `./HISTORY.md`。

## Context and Scope

- Context: Dockrev 目前把 `/` 作为认证后的 Overview 控制台，未授权访问者只能看到 401 阻断页。需要为所有访问者提供一个独立、只读、可匿名访问的导航入口，同时不暴露服务器资源与更新信息。
- In scope: 公开导航页的内容与字段边界、公开可见性配置、简化公开状态、账号区与命令面板的访问者能力矩阵、`/` 与 `/overview` 的路由边界、匿名读取与图标访问边界、主题与刷新行为。
- Out of scope: 管理控制台内各页面的功能改造、公开页面上的更新/生命周期动作、管理员配置界面、公开可见性的服务端写接口、公开模式认证方案语义变更、允许名单或其他认证配置的公开。

## Terms and Interfaces

- `公开导航页（public navigation page）`: 独立于管理控制台、只提供导航入口的页面，不包含任何管理功能；包括管理员在内的所有访问者都可访问。
- `公开可见性（public visibility）`: 一个服务是否出现在公开导航页的配置，独立于归档状态和控制台可见性；由 Compose 标签 `homepage.public=true` 显式声明。
- `公开状态（public status）`: 公开导航页对服务运行态的简化表达，只反映可观测的运行事实。
- `分类`: 公开导航页中服务的归属分组，只来自 `homepage.group`；未配置时归入“未分类”。
- `homepage.public`: Compose 服务标签；值为 `true` 时该服务可出现在公开导航页，缺失、`false` 或非法值等同于不公开。

| Interface | Kind | Change | Notes |
| --- | --- | --- | --- |
| `homepage.public` | Compose label | New | 与现有 `homepage.*` 标签一起由发现流程解析，无管理界面与写接口。 |
| `/` | Web route | Modify | 对所有访问者渲染公开导航页；不因鉴权结论重定向。 |
| `/overview` | Web route | New | 管理控制台 Overview 的规范地址。 |
| 公开导航读取 API | HTTP API | New | 匿名只读入口；只返回公开条目、分类、公开状态与账号区所需信息。具体路径由实现契约确定。 |
| 首页图标代理 | HTTP API | Modify | 现有白名单图标代理允许匿名读取，供公开导航页渲染图标。 |

## Requirements

### REQ-PNP-001

- `/` MUST always render the standalone public navigation page for every visitor: unauthorized, forbidden, administrator, and public mode alike. It MUST not render the management console shell.
- The public navigation page MUST provide only navigation entries, the command palette, theme switching and the account area. It MUST NOT provide resource metrics, update information, lifecycle actions, service detail entry points or any other management function.
- The management console Overview MUST have canonical route `/overview`. Console navigation, brand entry and command-palette home entry MUST target `/overview`.
- The application MUST NOT redirect visitors from `/` to `/overview` or based on any authentication/authorization conclusion. Administrators at `/` MUST remain on `/` and enter the console only through an explicit user action.
- OIDC login callback MUST continue to land on `/`; logout MUST land on `/`. Neither MUST auto-enter `/overview`.
- `/overview` and other console routes MUST keep the existing 401/403 blocking behavior; blocked pages MUST offer a link back to `/`.

### REQ-PNP-002

- A service MUST appear in the public navigation page only when both the service and its Stack are not archived, the Stack is not missing, it has a valid `homepage.href`, and its Compose definition sets `homepage.public=true`.
- Each public entry MUST expose only: category, icon, display name, description, destination link and public status.
- Display name MUST be `homepage.name`, falling back to the service name when absent. Description MUST come only from `homepage.description` and MUST be empty when absent; it MUST NOT fall back to the image reference. Icon MUST follow the existing `homepage.icon` syntax with a generic placeholder on absence or failure. Destination link MUST be the normalized `homepage.href`; invalid href values MUST exclude the entry.
- Category MUST come only from `homepage.group`; Stack names MUST NOT be used as a category fallback. Services without `homepage.group` MUST belong to the “未分类” category. Entries MUST be presented grouped by category with deterministic ordering; categories without public entries MUST be hidden.
- Public responses and pages MUST NOT expose image refs, tags, digests, resolved versions, CPU/memory/network metrics, candidate/update/version-inference data, jobs, logs, lifecycle events, ports, volumes, host or Compose paths, internal service/stack IDs, allowlists or other authentication configuration.
- An empty public set MUST render a truthful empty public navigation page, not an error or blocked page.

### REQ-PNP-003

- Public visibility MUST be configured only by the Compose label `homepage.public`. A value of `true` MUST expose the service; absence, empty value, `false` or any other value MUST keep it hidden.
- The label MUST be parsed together with the existing `homepage.*` labels during service discovery and persisted with the service's homepage metadata. Changes MUST take effect after rediscovery; no separate write API is required.
- Public visibility MUST NOT change authenticated console visibility or behavior. Archived, missing or invalid-href services MUST remain excluded from the public page even when the label is `true`.
- No admin configuration page, checkbox list or other extra interface MUST be required or added for public visibility.

### REQ-PNP-004

- Public status MUST be one of `running`, `stopped`, `partial` and `unknown`, mapped from the existing per-service runtime/lifecycle observation:
  - `running`: every observed replica is running.
  - `partial`: some, but not all, observed replicas are running.
  - `stopped`: observation succeeded and no observed replica is running, including a service with no created/running containers.
  - `unknown`: runtime observation is unavailable, incomplete or failed; absence of observation MUST NOT be inferred as stopped or failed.
- The public experience MUST NOT offer or infer `failed`. Update job failures, check failures, self-check findings, Docker healthcheck results and absent data MUST NOT be converted into a public status.
- The public navigation page MUST load status on initial load, refresh on tab focus/visibility recovery, and refresh at most every 60 seconds while visible. When observation is unavailable, the page MUST show `unknown` rather than a guessed state.

### REQ-PNP-005

- The public page account area MUST follow the server-reported viewer conclusion:

| Viewer | Account area | Console access |
| --- | --- | --- |
| unauthorized (401) | Display “登录” when the auth scheme provides `loginUrl`; in Forward Auth show a non-clickable “未登录” | None |
| forbidden (403) | Display current identity and “退出” only when `logoutUrl` exists | None |
| administrator | Display current identity and a dropdown containing “进入管理界面” to `/overview`, plus “退出” when `logoutUrl` exists | Via explicit dropdown action |
| public mode | Display “公开模式” and a dropdown containing “进入管理界面” | Via explicit dropdown action |

- The account area MUST use the server-reported identity and avatar. The public page MUST NOT expose allowlists, masked allowlist configuration or other authentication configuration details.
- Login and logout entries MUST appear only when the auth scheme supplies the corresponding URL; Dockrev MUST NOT invent a login URL for Forward Auth.

### REQ-PNP-006

- The public page command palette MUST enforce viewer-scoped commands:
  - Unauthorized (401): search categories, search services, and login (only when `loginUrl` exists).
  - Forbidden (403): search categories, search services, and logout (only when `logoutUrl` exists).
  - Administrator and public mode: the existing full management command palette plus public navigation category and service entries.
- Selecting a service entry MUST open `homepage.href` in a new tab. Selecting a category entry MUST filter or move to that category within the public page.
- Unauthorized and forbidden visitors MUST NOT be able to invoke console pages, Stack/Service detail pages, update, lifecycle or other management commands from the palette.

### REQ-PNP-007

- The public page MUST offer theme switching using the existing global theme preference, storage and theme tokens. It MUST NOT introduce a separate public-page theme state.
- Theme switching MUST work without an authenticated identity.

### REQ-PNP-008

- Exactly one new anonymous read surface MUST be introduced for the public navigation read model. It MUST return only the public fields required by REQ-PNP-002 and the account-area state required by REQ-PNP-005.
- All existing management APIs MUST keep requiring authorization. For unauthorized/forbidden requests to `/overview` and other console routes, the existing blocked-page conclusion MUST remain unchanged.
- The existing homepage icon proxy MUST allow anonymous read access for its allowlisted providers so public entries can render icons. Direct URL icon values continue to be loaded by the browser as icon references; no other API route is relaxed.

## Verification

### VER-PNP-001

- Method: Route/UI test plus route contract inspection for `/`, `/overview`, console links and OIDC callback.
- covers: `REQ-PNP-001`
- Pass condition: `/` renders the standalone public page for every viewer state without changing the URL; no redirect to `/overview` occurs; console Overview and console links use `/overview`; blocked console routes link back to `/`.

### VER-PNP-002

- Method: Backend fixture and API assertion with hidden, visible, archived, missing, invalid-href and categorized services; UI grouping and rendering test.
- covers: `REQ-PNP-002`
- Pass condition: Only services satisfying all visibility conditions are returned; the payload contains only the allowed fields; fallbacks and “未分类” behave as specified; no forbidden server resource fields appear; empty sets render an empty page.

### VER-PNP-003

- Method: Discovery/label parsing test for `homepage.public` values and rediscovery; UI/API surface inspection confirming no visibility configuration UI or write endpoint exists.
- covers: `REQ-PNP-003`
- Pass condition: Only `true` exposes the service; missing/false/invalid stay hidden; rediscovery updates visibility; console views are unchanged; no admin configuration interface is added.

### VER-PNP-004

- Method: Lifecycle mapping tests across running, partial, stopped, unknown and unavailable observations; frontend timing test for load/focus/60s refresh and no-data rendering.
- covers: `REQ-PNP-004`
- Pass condition: Public status takes only the four allowed values; no `failed` state is emitted or inferred; unavailable observation renders `unknown`; refresh occurs on load, visibility/focus recovery and no more than every 60 seconds.

### VER-PNP-005

- Method: Auth-scheme matrix test for 401, 403, administrator and public mode; assertions on account-area controls and absence of leaked auth configuration.
- covers: `REQ-PNP-005`
- Pass condition: Each viewer sees the specified identity/login/logout/management controls; Forward Auth has no clickable login URL; no allowlist details are rendered.

### VER-PNP-006

- Method: Command-palette capability test for 401, 403, administrator and public mode; interaction test for service open and category filter/jump.
- covers: `REQ-PNP-006`
- Pass condition: Unauthorized/forbidden visitors only receive the allowed public commands; management commands are unreachable; administrator/public mode receive the existing management palette plus public navigation entries; service links open in a new tab and category commands act on the page.

### VER-PNP-007

- Method: Frontend test for theme switching without a session and shared preference storage.
- covers: `REQ-PNP-007`
- Pass condition: Theme switching works while unauthorized and reads/writes the same global preference as the console.

### VER-PNP-008

- Method: API authorization tests for the anonymous read surface, private APIs, icon proxy and blocked routes.
- covers: `REQ-PNP-008`
- Pass condition: The public read surface is anonymously readable and returns only allowed fields; private APIs still return 401/403; allowlisted icon proxy paths are anonymously readable; no other route loses its authorization requirement.

## Related ADRs

- [ADR 0026: 公开导航页独立于管理控制台](../../adr/0026-public-navigation-page.md)
- [ADR 0027: 公开可见性由 Compose 标签显式声明](../../adr/0027-public-visibility-compose-label.md)

## Visual Evidence

- source_type: ui_demo
  target_program: mock-only
  capture_scope: page
  requested_viewport: 1440x900
  viewport_strategy: devtools-emulate
  margin_policy: trim_only
  evidence_surface: page
  sensitive_exclusion: N/A (mock-only data)
  submission_gate: approved
  evidence_note: 公开导航页在桌面视口下沿用首页分类卡片网格展示图标、名称、描述与简化状态，不出现资源指标、更新或控制台操作。
  image:
  ![Public navigation desktop](./assets/public-navigation-1440.png)

- source_type: ui_demo
  target_program: mock-only
  capture_scope: page
  requested_viewport: 393x852
  viewport_strategy: devtools-emulate
  margin_policy: trim_only
  evidence_surface: page
  sensitive_exclusion: N/A (mock-only data)
  submission_gate: approved
  evidence_note: 公开导航页在移动视口保持单列服务卡片，并保留顶部搜索入口、主题切换与账号区。
  image:
  ![Public navigation mobile](./assets/public-navigation-393.png)

## References

- `./IMPLEMENTATION.md`
- `./HISTORY.md`
- [`GLOSSARY.md`](../../../GLOSSARY.md)
