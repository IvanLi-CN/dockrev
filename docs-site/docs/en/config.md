---
title: Configuration
description: Runtime configuration reference for Dockrev API and Supervisor.
---

# Configuration

## Production must-haves

1. `DOCKREV_AUTH_MODE` (`forward` | `oidc` | `public`: one auth scheme per deployment, declared explicitly; unset or invalid fails startup)
2. `DOCKREV_AUTH_FORWARD_HEADER_NAME` (forward only; match your ingress user header)
3. `DOCKREV_AUTH_GROUP_HEADER_NAME` (forward only; if you use group-based authorization)
4. At least one of `DOCKREV_AUTH_ALLOWED_USER` or `DOCKREV_AUTH_ALLOWED_GROUP` for `forward` and `oidc`; not needed for `public`
5. `DOCKREV_DB_PATH` on durable storage
6. `DOCKREV_SUPERVISOR_STATE_PATH` on durable storage
7. `DOCKREV_IMAGE_REPO` matching the image repo you actually deploy

`DOCKREV_AUTH_MODE=oidc` additionally requires `DOCKREV_AUTH_OIDC_ISSUER`, `DOCKREV_AUTH_OIDC_CLIENT_ID`, `DOCKREV_AUTH_OIDC_CLIENT_SECRET`, and `DOCKREV_AUTH_OIDC_REDIRECT_URL`; the supervisor also needs `DOCKREV_DB_PATH` pointing at the shared database and the same `DOCKREV_AUTH_OIDC_ISSUER`.

## API core config (`dockrev-api`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `DOCKREV_HTTP_ADDR` | `0.0.0.0:50883` | API bind address |
| `DOCKREV_DB_PATH` | `./data/dockrev.sqlite3` | SQLite file path |
| `DOCKREV_DOCKER_CONFIG` | empty | Path to a Docker `config.json`; Dockrev stages it into a temporary Docker CLI config directory for update jobs and also copies Docker context metadata (`contexts/`) when the path is a real `config.json` |
| `DOCKREV_COMPOSE_BIN` | `docker-compose` | Compose command selector |
| `DOCKREV_AUTH_MODE` | required | Auth scheme; one of `forward`, `oidc`, `public`; unset or invalid fails startup |
| `DOCKREV_AUTH_FORWARD_HEADER_NAME` | `X-Forwarded-User` | Forward Auth user header name (forward only) |
| `DOCKREV_AUTH_GROUP_HEADER_NAME` | `Remote-Groups` | Forward Auth group header name (forward only) |
| `DOCKREV_AUTH_ALLOWED_USER` | empty | Single allowed Dockrev username (shared by `forward` and `oidc`) |
| `DOCKREV_AUTH_ALLOWED_GROUP` | empty | Single allowed Dockrev group (shared by `forward` and `oidc`) |
| `DOCKREV_AUTH_ALLOW_ANONYMOUS_IN_DEV` | `false` | Dev escape hatch for forward only; ignored in oidc and public mode |
| `DOCKREV_AUTH_OIDC_ISSUER` | required (`oidc`) | Identity provider issuer; must be `https://` (`http://` only for loopback hosts), discovered via `<issuer>/.well-known/openid-configuration` |
| `DOCKREV_AUTH_OIDC_CLIENT_ID` | required (`oidc`) | OIDC client ID |
| `DOCKREV_AUTH_OIDC_CLIENT_SECRET` | required (`oidc`) | OIDC client secret |
| `DOCKREV_AUTH_OIDC_REDIRECT_URL` | required (`oidc`) | Callback URL registered at the provider, exactly `<public origin>/api/auth/callback`; must be `https://` (`http://` only for loopback hosts), never derived from the instance public base URL |
| `DOCKREV_AUTH_OIDC_USER_CLAIM` | `preferred_username` | Username claim name |
| `DOCKREV_AUTH_OIDC_GROUPS_CLAIM` | `groups` | Groups claim name |
| `DOCKREV_SELF_UPGRADE_URL` | `/supervisor/` | Self-upgrade UI URL |
| `DOCKREV_IMAGE_REPO` | `ghcr.io/ivanli-cn/dockrev` | Dockrev service image repo matcher |
| `DOCKREV_SUPERVISOR_STATE_PATH` | empty | Optional for `dockrev-api`; set the same absolute path used by `dockrev-supervisor` so discovery can recognize the generated `self-upgrade.override.yml` |
| `DOCKREV_MANAGED_OVERRIDE_DIR` | beside the DB | Absolute durable directory for Stack-ID-derived image-only Compose provenance |
| `DOCKREV_WEBHOOK_SECRET` | empty | Shared secret for `/api/webhooks/trigger` |
| `DOCKREV_HOST_PLATFORM` | empty | Host platform override |
| `DOCKREV_DISCOVERY_INTERVAL_SECONDS` | `60` | Discovery interval |
| `DOCKREV_DISCOVERY_MAX_ACTIONS` | `200` | Max actions per discovery run |

Notes:

- `DOCKREV_AUTH_ALLOW_ANONYMOUS_IN_DEV` defaults to `false` and only affects `forward`; it is a dev escape hatch, not a deployable auth path, and is ignored in `oidc` and `public` mode.
- `DOCKREV_AUTH_ALLOWED_USER` and `DOCKREV_AUTH_ALLOWED_GROUP` are single-value allowlists shared by `forward` and `oidc`; Dockrev accepts either match when both are configured, so multiple administrators require a group.
- `401 auth_required` means no acceptable identity (`identity_missing` / `authz_config_missing`); `403 forbidden` means the identity is confirmed but is not an administrator (`authz_not_administrator`). Both make every feature unavailable.
- The anonymous public surface is `GET /api/health`, `GET /api/version`, and `/api/webhooks/*`, plus `GET /api/auth/login`, `GET /api/auth/callback`, and `POST /api/auth/logout` under `DOCKREV_AUTH_MODE=oidc`. Every other API/UI/supervisor route is still authorized inside Dockrev.
- A wrong `DOCKREV_IMAGE_REPO` breaks Dockrev self-upgrade detection in the UI.
- If you want discovery to classify the self-upgrade override as Dockrev-generated, `dockrev-api` and `dockrev-supervisor` must share the same absolute `DOCKREV_SUPERVISOR_STATE_PATH`, and that directory must be mounted into the Dockrev container at the same absolute path.
- This supervisor state contract is separate from update provenance. Updates use the durable managed override directory; old deleted `/tmp/dockrev-override-*.yml` files remain actionable discovery warnings.

## Check and retry controls

| Variable | Default | Purpose |
| --- | --- | --- |
| `DOCKREV_REGISTRY_RETRY_MAX_ATTEMPTS` | `3` | Retry attempts after 429 |
| `DOCKREV_REGISTRY_RETRY_BASE_MS` | `250` | Retry backoff base |
| `DOCKREV_REGISTRY_RETRY_MAX_MS` | `2000` | Retry backoff cap |
| `DOCKREV_REGISTRY_RATE_LIMIT_COOLDOWN_SECONDS` | `21600` | Per-host cooldown after registry 429 |
| `DOCKREV_DEPLOY_CHECK_LOCAL_COMMAND_TIMEOUT_SECONDS` | `12` | Preflight local probe timeout |

Fixed scheduler behavior:

- Check worker concurrency: `7`
- Worker start stagger: `1s`
- Registry per-host concurrency: `7`

When a runtime digest is already known, Docker Hub manifest checks use `HEAD` first to reduce pull quota pressure. After a registry 429, Dockrev enters a per-host cooldown instead of immediately amplifying retries.

## Supervisor config (`dockrev-supervisor`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `DOCKREV_SUPERVISOR_HTTP_ADDR` | `0.0.0.0:50884` | Supervisor bind address |
| `DOCKREV_SUPERVISOR_BASE_PATH` | `/supervisor` | Mounted base path |
| `DOCKREV_AUTH_MODE` | required | Auth scheme; must match the API |
| `DOCKREV_DB_PATH` | `./data/dockrev.sqlite3` (required under `oidc`) | Shared SQLite database; under `oidc` the supervisor validates login sessions read-only and refuses to start without it |
| `DOCKREV_AUTH_OIDC_ISSUER` | required for `oidc` | must equal the API's issuer; a session recorded under any other issuer is refused |
| `DOCKREV_AUTH_FORWARD_HEADER_NAME` | `X-Forwarded-User` | Supervisor Forward Auth user header name |
| `DOCKREV_AUTH_GROUP_HEADER_NAME` | `Remote-Groups` | Supervisor Forward Auth group header name |
| `DOCKREV_AUTH_ALLOWED_USER` | empty | Single allowed Supervisor username; under `oidc` at least one of the pair is required |
| `DOCKREV_AUTH_ALLOWED_GROUP` | empty | Single allowed Supervisor group; under `oidc` at least one of the pair is required |
| `DOCKREV_AUTH_ALLOW_ANONYMOUS_IN_DEV` | `false` | Dev escape hatch for forward only; ignored in oidc and public mode |
| `DOCKREV_SUPERVISOR_TARGET_IMAGE_REPO` | `ghcr.io/ivanli-cn/dockrev` | Target image repo for self-upgrade |
| `DOCKREV_SUPERVISOR_TARGET_CONTAINER_ID` | empty | Override auto-matched container |
| `DOCKREV_SUPERVISOR_DOCKER_HOST` | empty | Docker endpoint override |
| `DOCKREV_SUPERVISOR_COMPOSE_BIN` | `docker-compose` | Compose command selector |
| `DOCKREV_SUPERVISOR_STATE_PATH` | `/supervisor-state/self-upgrade.json` in the official Compose | Persisted operation state; when set it must be absolute and its parent must be readable |

## Production baseline

- Declare the auth scheme: `DOCKREV_AUTH_MODE=forward` (or `oidc`, `public`); one scheme per deployment
- Under `forward`, ensure trusted Forward Auth header injection
- Persist DB/state on durable volumes
- Reduce Docker socket exposure (or use socket proxy)
- After changes, run `GET /api/deploy-check/report` and `GET /supervisor/health` as an allowlist-matching identity: a forwarded header under `forward`, or a completed login under `oidc`
