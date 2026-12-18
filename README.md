# Dockrev

Dockrev is a self-hosted Docker/Compose update manager.

Product requirements: see [`docs/PRD.md`](docs/PRD.md). Current topic specs: [`docs/specs/README.md`](docs/specs/README.md).

## Documentation site

Complete deployment, usage, operations, troubleshooting, and API docs live in the Rspress docs site:

- Source: `docs-site/`
- Local dev: `bun run docs:dev` (default `http://127.0.0.1:50885`)
- Local build: `bun run docs:build`
- Local preview: `bun run docs:preview` (default `http://127.0.0.1:50885`)
- Port override: `DOCS_PORT=<port> bun run docs:dev` / `DOCS_PORT=<port> bun run docs:preview`
- Online (GitHub Pages): published by `.github/workflows/docs-pages.yml`
  - Docs: site root
  - Storybook: `/storybook/` QA/component surface
- Online demo (separate site, EdgeOne Makers): <https://dockrev-demo.ivanli.cc/>
  - Source: `web/` demo build (`vite --mode demo`, `dist-demo/`)
  - Deployed only by `Release`; the bundle carries its own build-time version

This README intentionally stays as a quick entrypoint.

## Tech stack (selected)

Back-end (Rust):

- Runtime: Tokio
- HTTP API: Axum
- Logging: tracing + tracing-subscriber
- Docker Engine access: resource monitoring and service lifecycle observation read the Engine API over the mounted socket / `DOCKER_HOST`; other operational paths still use the `docker` CLI. When using `docker-socket-proxy`, enable `EVENTS=1`; without it, operations continue but lifecycle boundaries are recorded as incomplete.
- Registry auth: reads `DOCKREV_DOCKER_CONFIG` when configured
- State: SQLite

Front-end (React + TypeScript):

- Bundler/dev server: Vite
- UI: React + TypeScript

## Repo layout

- `crates/dockrev-api`: Rust HTTP API + worker runtime (initial scaffold)
- `crates/dockrev-supervisor`: Self-upgrade supervisor (independent console + executor)
- `web`: React + TypeScript (Vite) front-end

## Dev quickstart

Install repo hooks and project-local dependencies:

```bash
bun run hooks:install
bun run bootstrap:worktree
```

The hook installer writes a shared Git `post-checkout` hook for linked worktrees. On checkout it runs `scripts/bootstrap-worktree.sh`, which installs the root, `web/`, and `docs-site/` Bun dependencies with frozen lockfiles, then runs `cargo fetch --locked`. It does not install Bun, Rust, Playwright browsers, Docker, or other system packages. Set `DOCKREV_BOOTSTRAP_SKIP=1` to skip the automatic hook run.

Backend:

```bash
DOCKREV_AUTH_MODE=public DOCKREV_HTTP_ADDR=127.0.0.1:50883 DOCKREV_DB_PATH=/tmp/dockrev.sqlite3 cargo run -p dockrev-api --bin dockrev
```

Supervisor (self-upgrade console):

```bash
DOCKREV_AUTH_MODE=public DOCKREV_SUPERVISOR_HTTP_ADDR=127.0.0.1:50884 cargo run -p dockrev-supervisor --bin dockrev-supervisor
```

Front-end:

```bash
cd web
bun install
bun run dev
```

Public demo site (separate deployment, mock-only):

```bash
cd web
bun run demo:app        # dev server on the demo variant
bun run build:demo      # static site in web/dist-demo/
bun run test:demo-site  # deep-link + scene smoke over dist-demo/
```

The demo is its own site, not a docs subdirectory. It reuses the real app routes and state model with browser-only mock data, and its version comes from the build (`web/build-info.json`), never from `/api/version`.

Storybook:

```bash
cd web
bun run storybook:start
```

Shared testbox Compose regression (high-cost integration test):

```bash
./scripts/verify_shared_testbox_compose_v2.sh --json-out /tmp/dockrev-compose-v2.json
```

The script synchronizes the current checkout to an isolated `/srv/codex/**` run on
`codex-testbox`, uses a unique Compose project, builds the current Dockrev binary,
and runs real plugin, standalone, and simulated Compose V1 cases. It verifies the
deploy-check executor result, empty `ps -a` -> `stopped`, the actual no-pull
`up -d --pull never --no-recreate [--no-deps]` command, and the V1
`503 compose_v2_required` write gate. The run cleans only its own containers,
networks, images, and remote directory; use `--keep-run` only for manual review.

Codex UI/UX skill (UI UX Pro Max):

```bash
npx -y uipro-cli@2.2.3 init --ai codex --offline
python3 .codex/skills/ui-ux-pro-max/scripts/search.py "dockrev docker compose dashboard" --design-system -f markdown
```

Open:

- Public navigation (embedded): `http://127.0.0.1:50883/`
- Management console: `http://127.0.0.1:50883/overview`
- Supervisor: `http://127.0.0.1:50884/`
- API health: `http://127.0.0.1:50883/api/health`
- API version: `http://127.0.0.1:50883/api/version`
- Mock-only demo: run `bun run demo:app` and open the printed Vite URL

## Runtime config

Environment variables (API):

- `APP_EFFECTIVE_VERSION` (optional) effective version used by `/api/version` (defaults to `CARGO_PKG_VERSION`)
- `DOCKREV_HTTP_ADDR` (default `0.0.0.0:50883`)
- `DOCKREV_DB_PATH` (default `./data/dockrev.sqlite3`)
- `DOCKREV_DOCKER_CONFIG` (optional) path to a Docker `config.json`; Dockrev stages it into a temporary Docker CLI config directory for update-job `docker compose` / `docker pull` auth, and also copies Docker context metadata (`contexts/`) when the configured path is a real `config.json`
- `DOCKREV_COMPOSE_BIN` (default `docker-compose`; set to `docker` to use the plugin)
- `DOCKREV_DEPLOY_CHECK_LOCAL_COMMAND_TIMEOUT_SECONDS` (default `8`; must be `>= 1`) timeout for local `docker info` / `compose version` probes used by `GET /api/deploy-check/report`
- `DOCKREV_AUTH_MODE` (required) the single identity source a deployment accepts: `forward`, `oidc`, or `public`; unset or invalid values fail startup
- `DOCKREV_AUTH_FORWARD_HEADER_NAME` (default `X-Forwarded-User`) trusted Forward Auth user header (`forward` only)
- `DOCKREV_AUTH_GROUP_HEADER_NAME` (default `Remote-Groups`) trusted Forward Auth group header (`forward` only)
- `DOCKREV_AUTH_ALLOWED_USER` / `DOCKREV_AUTH_ALLOWED_GROUP` (optional for `forward`; at least one is required for `oidc`) single-value allowlist shared by both; multiple administrators come from a group
- `DOCKREV_AUTH_OIDC_ISSUER` / `_CLIENT_ID` / `_CLIENT_SECRET` / `_REDIRECT_URL` (required for `oidc`) discovery issuer, client credentials, and the exact `/api/auth/callback` URL registered at the identity provider
- `DOCKREV_AUTH_OIDC_USER_CLAIM` / `_GROUPS_CLAIM` (default `preferred_username` / `groups`) OIDC claims read as the username and groups
- `DOCKREV_AUTH_ALLOW_ANONYMOUS_IN_DEV` (default `false`) development escape hatch for `forward` deployments without an allowlist; ignored in `oidc` and `public` mode
- Requests with no acceptable identity return `401 auth_required`; a confirmed identity that is not an administrator returns `403 forbidden`. Both make management features unavailable; the public navigation page remains readable.
- Anonymous public surface is limited to `GET /api/health`, `GET /api/version`, `GET /api/public/navigation`, `GET /api/homepage-icons/*`, the public navigation page at `/`, and `/api/webhooks/*`; `/overview`, all other console routes and `/supervisor/*` rely on Dockrev authorization even when the gateway transparently forwards anonymous requests.
- Public navigation visibility is configured per service with the Compose label `homepage.public=true`; services without it stay hidden, and only active services with a valid `homepage.href` can appear.
- `DOCKREV_SELF_UPGRADE_URL` (default `/supervisor/`) UI jump target for “升级 Dockrev”
- `DOCKREV_IMAGE_REPO` (default `ghcr.io/ivanli-cn/dockrev`) image repo used by the UI to detect which service is “Dockrev” for showing “升级 Dockrev” (example: set to `dockrev` for local images like `dockrev:local`)
- `DOCKREV_SUPERVISOR_STATE_PATH` (optional for `dockrev-api`; set the same absolute path used by `dockrev-supervisor` so discovery can recognize the generated `self-upgrade.override.yml`)
- `DOCKREV_MANAGED_OVERRIDE_DIR` (optional absolute directory for durable image-only Compose provenance; defaults to `managed-overrides` beside `DOCKREV_DB_PATH`)
- `DOCKREV_WEBHOOK_SECRET` (optional) shared secret for `/api/webhooks/trigger`
- `DOCKREV_HOST_PLATFORM` (optional) override host platform (example `linux/amd64`)
- `DOCKREV_DISCOVERY_INTERVAL_SECONDS` (default `60`; must be `>= 10`)
- `DOCKREV_DISCOVERY_MAX_ACTIONS` (default `200`) max actions returned by `POST /api/discovery/scan`
- Check scheduling is fixed: `7` concurrent check workers with a `1s` stagger between worker starts (not runtime-configurable)
- Registry host concurrency is fixed: `7` in-flight requests per host (independent fixed cap; not runtime-configurable)
- Legacy `DOCKREV_CHECK_CONCURRENCY` / `DOCKREV_REGISTRY_PER_HOST_CONCURRENCY` are deprecated:
  any value = warning + ignored (remove them)
- `DOCKREV_REGISTRY_RETRY_MAX_ATTEMPTS` (default `3`) max retry attempts after a `429 Too Many Requests`
- `DOCKREV_REGISTRY_RETRY_BASE_MS` (default `250`; must be `>= 1`) exponential backoff base for `429` retries
- `DOCKREV_REGISTRY_RETRY_MAX_MS` (default `2000`; must be `>= DOCKREV_REGISTRY_RETRY_BASE_MS`) max single retry delay
- `DOCKREV_REGISTRY_RATE_LIMIT_COOLDOWN_SECONDS` (default `21600`; must be `>= 1`) per-host cooldown after registry `429`; Docker Hub manifest checks use `HEAD` first when a runtime digest is already known

Environment variables (Supervisor):

- `DOCKREV_SUPERVISOR_HTTP_ADDR` (default `0.0.0.0:50884`)
- `DOCKREV_SUPERVISOR_BASE_PATH` (default `/supervisor`)
- `DOCKREV_AUTH_MODE` (required) the same single scheme as the API; unset or invalid values fail startup
- `DOCKREV_DB_PATH` (default `./data/dockrev.sqlite3`) the API database the console validates login sessions against
- `DOCKREV_AUTH_OIDC_ISSUER` (required for `oidc`) must equal the API's issuer; a session minted by any other issuer is refused
- `DOCKREV_AUTH_ALLOWED_USER` / `DOCKREV_AUTH_ALLOWED_GROUP` (at least one is required for `oidc`) the same single-value allowlist as the API; a validated session whose claims match neither is refused
- `DOCKREV_AUTH_FORWARD_HEADER_NAME` / `DOCKREV_AUTH_GROUP_HEADER_NAME` (default `X-Forwarded-User` / `Remote-Groups`; `forward` only) must match the API's headers
- `DOCKREV_SUPERVISOR_TARGET_IMAGE_REPO` (default `ghcr.io/ivanli-cn/dockrev`)
- `DOCKREV_SUPERVISOR_TARGET_CONTAINER_ID` (optional) override auto-match
- `DOCKREV_SUPERVISOR_TARGET_COMPOSE_PROJECT` / `DOCKREV_SUPERVISOR_TARGET_COMPOSE_SERVICE` / `DOCKREV_SUPERVISOR_TARGET_COMPOSE_FILES` (optional overrides)
- `DOCKREV_SUPERVISOR_DOCKER_HOST` (optional) docker engine endpoint
- `DOCKREV_SUPERVISOR_COMPOSE_BIN` (default `docker-compose`; set to `docker` to use the plugin)
- `DOCKREV_SUPERVISOR_STATE_PATH` (default `./data/supervisor/self-upgrade.json`)

## UI: navigation / scan / preview / apply

- Public Demo vs Storybook:
  - Demo (`https://dockrev-demo.ivanli.cc/`) is a separate site with real routes and seeded mock state.
  - Storybook (`/storybook/`) remains the QA/component/state gallery and is not the public product demo.

- Navigation: `/` is the public navigation page with grouped service cards, search, theme switch and simplified status; the management console Overview lives at `/overview` with live resource summaries and operations.
- Operations: Services (`/services`) is the update and recovery dashboard.
- Scan: Overview/Services “立即扫描”
- Preview (dry-run): Service detail “预览更新”
- Apply (one-click):
  - Services: “更新全部” / “更新此 stack” + service row “执行更新”
  - Service detail: split dropdown with “预览更新 / 更新 / 回滚”; the primary action is “更新” when a candidate exists, otherwise “回滚”. When an update, rollback, or lifecycle task is active, only its owning action group shows progress and can open the task; the other desktop group is disabled with an occupancy tooltip, while mobile keeps the menu discoverable and disables non-owner items with the existing toast.
- Lifecycle: the service detail split dropdown keeps its existing confirmation rules. Running services default to “停止”, stopped services default to “启动”; Compose V2 start uses `up -d --pull never --no-recreate --no-deps`, so it does not pull, replace an existing container, or start dependencies. Compose V1, an unparseable version, or a failed version probe is rejected by the deploy-check/write gate with `compose_v2_required`. Stop and restart require confirmation. Partial or unknown replica state remains discoverable but disabled, and Dockrev itself keeps its Supervisor-only upgrade action. In the detail service navigation, right-click, touch long press, the Context Menu key, or `Shift+F10` opens direct Stack/Service shortcuts for start or restart, stop, and update. Stack start uses project-level `up -d --pull never --no-recreate`; service start also adds `--no-deps`.
- Dockrev self-upgrade:
  - For the Dockrev service, “升级 Dockrev” jumps to the supervisor console (disabled unless `GET {selfUpgradeBaseUrl}/self-upgrade` returns 2xx; a 401 means no acceptable identity reached the supervisor under the declared auth scheme — a missing Forward Auth header, or a missing or expired login session).

## Auto-discovery (Compose projects)

Dockrev automatically discovers Docker Compose projects by scanning running containers and grouping by Compose labels:

- `com.docker.compose.project`
- `com.docker.compose.project.config_files`

Notes:

- Auto-discovery is always enabled (no enable/disable switch).
- Manual stack registration (`POST /api/stacks`) is disabled.
- The `config_files` paths are **container-visible absolute paths**. If Dockrev runs in a container, you must bind-mount the host directories into Dockrev **read-only at the same absolute path**, otherwise discovery will surface an actionable error (mount missing/unreadable).
- Automatic updates write a durable image-only override below `DOCKREV_MANAGED_OVERRIDE_DIR`, named from the immutable Stack ID. The file is committed atomically and retained across restarts; `/tmp/dockrev-override-*.yml` is no longer used for `compose up`.
- A deleted historical `/tmp/dockrev-override-*.yml` remains a visible `warning:config_files_stale_dockrev_temp_override`. An administrator can explicitly reconcile it from the UI; reconciliation resolves the running image RepoDigest, uses `--pull never --no-deps --force-recreate`, verifies image IDs/health, and rescans discovery. It never guesses a tag or pulls an image.
- A readable, strictly image-only managed override is the canonical Compose superset. User overrides, unreadable managed files, unsafe content, and self-upgrade state mount failures remain visible warnings or invalid projects.
- A discovered project that is absent from the running Docker container list is reconciled from its saved Compose files. Readable, valid files produce `stopped`, which keeps the Stack visible and startable through its existing lifecycle action.
- Dockrev marks a Stack as `missing` only when every saved Compose file is absent (`ENOENT`). This discovery state is independent from user archive state: missing records stay available in the dedicated missing Stack view, while partial absence, permission or I/O failures, and parse failures remain visible as non-deletable discovery states.
- A later healthy scan clears the `missing` state and preserves the Stack ID; a user archive is never changed by discovery. Permanently deleted records are rediscovered with a new Stack ID.

## Deploy (minimal)

See `deploy/README.md` for a minimal Docker Compose deployment.

## Releases / Images

- GHCR (Dockrev): `ghcr.io/ivanli-cn/dockrev:<semver>`
- GHCR (Supervisor): `ghcr.io/ivanli-cn/dockrev-supervisor:<semver>`
- The complete maintainer contract is in [`docs/release.md`](docs/release.md).
- `Release` has one required `target` input: `major`, `minor`, `patch`, `alpha`, `beta`, `rc`, or a supported exact SemVer value. The only allocation baseline is the highest verified final GitHub Release; `VERSION` is not a release input.
- Numeric intents calculate the next major, minor, or patch from that baseline. Prerelease intents resolve the next lineage from existing `vX.Y.Z-<channel>.N` tags; a stable baseline may start any prerelease channel directly. Reverse and skipped transitions inside a lineage fail closed. `dev` and `none` are unsupported.
- Preflight requires the dispatch source to be `main`, signed, reachable from `main`, and covered by a successful `CI (main)` run. `Release` never creates or merges a pull request and never writes to `main`.
- `Release` publishes stable GitHub Releases and versioned GHCR images, advancing `latest` only for a stable release. Alpha, beta, and RC publish GitHub prereleases and versioned GHCR images without changing `latest`.
- One identity-bound artifact bundle supplies all Linux binaries, archives, checksums, and both container images. Publication verifies its file hashes and GitHub artifact SHA-256, records image digests in `release-images.json`, and reuses existing tags or digests only when they belong to the same source.
- Failed publication context is uploaded as structured JSON and delivered through the selected OIDC/Oidrune notifier. Version files, reservation refs, completion checks, historical identity backfill and release queues are not part of this contract.
- GitHub Releases include Linux binaries for `dockrev` and `dockrev-supervisor` (amd64/arm64 × gnu/musl) as `.tar.gz` + `.sha256`
- Release assets are validated as executable binaries (the workflow enforces `chmod +x` before packaging to avoid artifacts losing exec bits)

## Notifications

Notifications are configured via UI (stored in SQLite; secrets are masked on read):

- Webhook: POSTs a JSON payload to the configured URL
- Telegram: calls `sendMessage`
- Email: `smtpUrl` supports `?to=a@example.com,b@example.com&from=Dockrev <noreply@example.com>`
- Web Push: configure VAPID keys, then use the UI buttons to subscribe/unsubscribe and test

## GitHub Packages (GHCR) webhook

Dockrev can register GitHub repository webhooks for the `package` event (GitHub Packages / GHCR). When a new package version is published, GitHub calls back Dockrev and Dockrev triggers a discovery scan.

- Configure in Settings UI: targets (repo URL / profile URL / username), repo selection (default all), PAT (masked), and callback URL.
- PAT requirements: must be able to list repositories (for owner targets) and manage repository webhooks for the selected repos.
- Callback URL must be reachable by GitHub (public HTTPS).

VAPID keys can be generated with:

```bash
bunx web-push generate-vapid-keys --json
```
