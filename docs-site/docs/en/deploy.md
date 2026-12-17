---
title: Deployment
description: Production deployment guide for Dockrev with transparent Forward Auth ingress.
---

# Deployment

## Minimal topology

`deploy/docker-compose.yml` includes three services:

- `gateway` (nginx): external entrypoint
- `dockrev`: API + embedded UI
- `supervisor`: self-upgrade executor and console

## Recommended rollout steps

1. Prepare the data directory and Docker credentials file.
2. With `DOCKREV_AUTH_MODE=forward`, verify the reverse proxy can inject trusted user/group headers for signed-in users while still passing anonymous requests through to Dockrev.
3. Start compose and verify the anonymous health endpoints.
4. Use an allowlist-matching identity to complete discovery/check and deploy-check regression.

## Production essentials

- Declare the auth scheme: `DOCKREV_AUTH_MODE=forward` (or `oidc`); `public` applies no identity and no allowlist, so pick it only when another layer enforces access
- Forward only: inject `DOCKREV_AUTH_FORWARD_HEADER_NAME` and, if used, `DOCKREV_AUTH_GROUP_HEADER_NAME`
- Set at least one of `DOCKREV_AUTH_ALLOWED_USER` or `DOCKREV_AUTH_ALLOWED_GROUP` for `forward` and `oidc`; not needed for `public`
- Persist DB (`DOCKREV_DB_PATH`) and supervisor state
- Mount compose files read-only at the same absolute host paths

## Copyable Traefik + Authelia example

The repo includes a production-oriented Forward Auth example you can copy directly:

- `deploy/examples/traefik-authelia/docker-compose.yml`
- `deploy/examples/traefik-authelia/authelia/configuration.yml`
- `deploy/examples/traefik-authelia/authelia/users.yml`
- `deploy/examples/traefik-authelia/README.md`

This example keeps all Dockrev traffic on normal service/path routers. Traefik does not split webhooks and does not enforce Dockrev-specific user/group/path ACL; Dockrev owns the public/protected boundary.

## Forward Auth (Traefik + Authelia)

### Responsibility split

- **Traefik**: routing, TLS, and Forward Auth subrequests.
- **Authelia**: session portal and trusted identity source; no Dockrev-specific ACL in this topology.
- **Dockrev / Supervisor**: the auth scheme decides where identity comes from (`forward` reads proxy headers, `oidc` reads Dockrev's own login session); they classify public routes and apply the `DOCKREV_AUTH_ALLOWED_USER` / `DOCKREV_AUTH_ALLOWED_GROUP` allowlist shared by `forward` and `oidc`, refusing with `401 auth_required` or `403 forbidden`.

### Transparent pass-through pattern

Keep the Dockrev domain transparent on the Authelia side:

```yaml
access_control:
  default_policy: deny
  rules:
    - domain: dockrev.example.com
      policy: bypass
```

Attach the same Forward Auth middleware to Dockrev and Supervisor routes in Traefik:

```yaml
http:
  middlewares:
    dockrev-forward-auth:
      forwardAuth:
        address: http://authelia:9091/api/authz/forward-auth
        trustForwardHeader: true
        authResponseHeaders:
          - Remote-User
          - Remote-Groups
```

Keep Dockrev's own authorization configured in the application (`DOCKREV_AUTH_MODE=forward`):

```env
DOCKREV_AUTH_MODE=forward
DOCKREV_AUTH_FORWARD_HEADER_NAME=Remote-User
DOCKREV_AUTH_GROUP_HEADER_NAME=Remote-Groups
DOCKREV_AUTH_ALLOWED_USER=
DOCKREV_AUTH_ALLOWED_GROUP=ops
# Under MODE=oidc, use these four instead of the header settings
# DOCKREV_AUTH_OIDC_ISSUER=https://auth.example.com
# DOCKREV_AUTH_OIDC_CLIENT_ID=dockrev
# DOCKREV_AUTH_OIDC_CLIENT_SECRET=
# DOCKREV_AUTH_OIDC_REDIRECT_URL=https://dockrev.example.com/api/auth/callback
# DOCKREV_AUTH_ALLOW_ANONYMOUS_IN_DEV only affects forward and defaults to false; do not enable it in production
```

Operationally this means:

- Operators sign in via `https://auth.example.com` when they want Authelia to attach `Remote-*` headers.
- Requests without a session still reach Dockrev; protected API/UI/supervisor routes return Dockrev-generated `401 auth_required` instead of a gateway ACL page.
- Dockrev treats `DOCKREV_AUTH_ALLOWED_USER` and `DOCKREV_AUTH_ALLOWED_GROUP` as single-value allowlists and accepts either match when both are set.

Under `oidc`, the callback URL registered at the provider is exactly `<public origin>/api/auth/callback` and is never derived from the instance public base URL. Login sessions live in Dockrev's SQLite, survive restart, and logout deletes the session.

### Route boundary

- **Anonymous public API**: `GET /api/health`, `GET /api/version`, `/api/webhooks/*`; under `DOCKREV_AUTH_MODE=oidc` add `GET /api/auth/login`, `GET /api/auth/callback`, and `POST /api/auth/logout`
- **Protected API**: every other `/api/**`, including `GET /api/deploy-check/report`
- **Protected UI / Supervisor**: all business SPA routes and `/supervisor/*`
- **Webhook validation**: still handled inside Dockrev

## Use released images

```yaml
services:
  dockrev:
    image: ghcr.io/ivanli-cn/dockrev:<semver>
  supervisor:
    image: ghcr.io/ivanli-cn/dockrev-supervisor:latest
```

Notes:

- `latest` is updated by the stable release workflow only.
- Prefer `0.3.5+` to avoid historical executable-bit issues.

## Paths and proxy routing

- Dockrev app: `/` and `/api/*`
- Supervisor app: `/supervisor/*`
- Self-upgrade jump path: `DOCKREV_SELF_UPGRADE_URL` (default `/supervisor/`)

## Deployment checks

- Anonymous `GET /api/health` and `GET /api/version` return `200`
- Anonymous `GET /api/deploy-check/report`, `GET /supervisor/health`, and `GET /supervisor/version` return Dockrev-generated `401 auth_required`
- An allowlist-matching forwarded identity can access deploy-check, the business UI, and `/supervisor/*`
