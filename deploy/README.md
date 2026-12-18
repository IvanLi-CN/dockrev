# Deploy (minimal)

This directory contains a minimal Docker Compose deployment with a reverse proxy:

For complete production docs (deployment, operations, integrations, API reference), use the Rspress docs site in `docs-site/`.

- `gateway` (nginx): routes `/` + `/api/*` to Dockrev, and `/supervisor/*` to the supervisor
- `dockrev`: Rust backend + embedded web UI
- `supervisor`: self-upgrade executor + console (stays available while Dockrev restarts)

## Quickstart

```bash
cd deploy
mkdir -p data

# Copy your Docker credentials (read-only). This is optional, but required for private registries.
# Dockrev stages this file for update jobs, so you do not need to also mount /root/.docker/config.json.
cp ~/.docker/config.json data/docker-config.json
# If you rely on Docker contexts, point DOCKREV_DOCKER_CONFIG at a real config.json path instead of a renamed copy.

# Nothing in front of this gateway supplies an identity, so the local topology runs in the
# explicitly declared public mode. A real deployment uses forward with an allowlist, or oidc.
DOCKREV_AUTH_MODE=public docker compose up --build
```

Open:

- Public navigation (via gateway): `http://127.0.0.1:50883/`
- Management console Overview (via gateway): `http://127.0.0.1:50883/overview`
- API health (via gateway): `http://127.0.0.1:50883/api/health`
- Self-upgrade console (via gateway): `http://127.0.0.1:50883/supervisor/`

## Registering a stack

Dockrev automatically discovers Docker Compose projects by scanning containers for Compose labels and registering stacks automatically.

Important: Dockrev reads compose files from inside the `dockrev` container. The Compose label `com.docker.compose.project.config_files` contains **absolute paths** that must exist and be readable in the container. When Dockrev runs in Docker:

- Bind-mount the host compose directories into the container **read-only at the same absolute path** (example in `docker-compose.yml`)
- If the mount is missing/mismatched, discovery will not register/update the stack and will surface an actionable error

## Self-upgrade (Dockrev updates Dockrev)

The `supervisor` container is designed to keep the self-upgrade console available during the Dockrev restart window.

Notes:

- The Dockrev UI probes `GET /supervisor/self-upgrade` (same origin) before enabling the “升级 Dockrev” entry (a `401` means Dockrev authorization denied the request or no trusted identity reached Supervisor).
- Self-upgrade uses Docker + Compose on the host via the mounted Docker socket. The target compose files must be readable inside the supervisor container too (same absolute path requirement).
- Self-upgrade writes its state and `self-upgrade.override.yml` below the shared `/supervisor-state` mount. The API receives that path read-only and the supervisor receives it read-write; the deployment smoke test verifies supervisor write/API read.
- Automatic updates use the durable image-only managed override directory and never pass a `/tmp/dockrev-override-*.yml` path to `compose up`. Historical deleted temporary overrides remain visible until an administrator explicitly reconciles them.

## Traefik + Authelia example

If you want a production-oriented Forward Auth deployment you can copy directly, use:

- `deploy/examples/traefik-authelia/docker-compose.yml`
- `deploy/examples/traefik-authelia/authelia/configuration.yml`
- `deploy/examples/traefik-authelia/authelia/users.yml`
- `deploy/examples/traefik-authelia/README.md`

This example keeps all Dockrev and Supervisor traffic on normal service/path routers. Traefik only forwards trusted identity headers from Authelia when a session exists; it does not perform Dockrev-specific user/group/path ACL and it does not split webhooks into special public routers.

## Authentication

`DOCKREV_AUTH_MODE` is required and names the single identity source this deployment accepts: `forward`, `oidc`, or `public`. One deployment enables exactly one of them; there is no fallback, no union, and no implicit default.

`DOCKREV_AUTH_ALLOWED_USER` and `DOCKREV_AUTH_ALLOWED_GROUP` are shared by every scheme that has an identity. Each holds a single value; when both are set, Dockrev allows the request when either the user or the group matches. Multiple administrators are expressed by a group.

A request with no acceptable identity gets `401 auth_required`; a confirmed identity that is not allowed gets `403 forbidden`. Both make management features unavailable, and the web console blocks on both; the public navigation page at `/` remains readable.

The anonymous public surface is limited to `GET /api/health`, `GET /api/version`, `GET /api/public/navigation`, `GET /api/homepage-icons/*`, the public navigation page at `/`, and `/api/webhooks/*`. `/overview` and other console/supervisor routes rely on Dockrev authorization even when the gateway transparently forwards anonymous requests.

Public navigation entries are opt-in: set the Compose service label `homepage.public=true` (with a valid `homepage.href`) to publish it. Services without the label remain hidden.

### `forward`

- Production may use trusted identity forwarding in front of Dockrev. Traefik / Authelia may establish identity, but Dockrev authorizes the request by matching `DOCKREV_AUTH_ALLOWED_USER` and/or `DOCKREV_AUTH_ALLOWED_GROUP`.
- `DOCKREV_AUTH_FORWARD_HEADER_NAME` and `DOCKREV_AUTH_GROUP_HEADER_NAME` name the trusted headers and apply only to this scheme.
- `DOCKREV_AUTH_ALLOW_ANONYMOUS_IN_DEV` defaults to `false` and is a development escape hatch for a forwarding setup without an allowlist. It is ignored in `oidc` and `public` mode and is not a deployable authorization path.
- For transparent Traefik + Authelia, apply the same `forwardAuth` middleware to Dockrev and Supervisor routes and keep the Authelia policy for `dockrev.example.com` at `bypass`, so Dockrev receives either trusted headers or no identity at all.

### `oidc`

- `DOCKREV_AUTH_OIDC_ISSUER` is discovered through `<issuer>/.well-known/openid-configuration`; the issuer reported by that document must match.
- `DOCKREV_AUTH_OIDC_CLIENT_ID`, `DOCKREV_AUTH_OIDC_CLIENT_SECRET`, and `DOCKREV_AUTH_OIDC_REDIRECT_URL` are required. Register exactly `<public origin>/api/auth/callback` at the identity provider; Dockrev never derives the callback from the instance public base URL, because that value is stored in the database and is empty on first boot.
- The username is read from `DOCKREV_AUTH_OIDC_USER_CLAIM` (default `preferred_username`) and groups from `DOCKREV_AUTH_OIDC_GROUPS_CLAIM` (default `groups`). When the provider does not publish the group claim, only the username entry of the allowlist can match.
- Login sessions are owned by Dockrev and stored in its SQLite database (`auth_sessions`). The cookie is `HttpOnly; Secure; SameSite=Lax`; a session lasts at most 7 days and expires after 12 hours idle; logout deletes the row. Sessions survive a restart, so the supervisor console stays reachable during a self-upgrade.
- The supervisor validates the same session rows read-only, so it needs `DOCKREV_DB_PATH` to point at the shared database file.

### `public`

- `DOCKREV_AUTH_MODE=public` makes every request use the full feature set with no identity. It is reachable only because a deployment declared it.
- Do not select it on a host that the internet can reach.

## Using a released image

The root README documents the currently published images and runtime variables.
