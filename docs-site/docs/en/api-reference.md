---
title: API Reference (Complete)
description: Full endpoint inventory for Dockrev API and Supervisor API.
---

# API Reference (Complete)

This page documents every HTTP route exposed in:

- `crates/dockrev-api/src/api/mod.rs`
- `crates/dockrev-supervisor/src/app.rs`

## Authentication model

- **Public**: no auth header required.
- **Protected**: the identity source follows `DOCKREV_AUTH_MODE` — `forward` reads the trusted headers the ingress forwards, `oidc` reads the Dockrev login session, and `public` produces no identity and applies no allowlist; `forward` and `oidc` decide identically, and the refusal is `401 auth_required` or `403 forbidden`.
- **Forward Auth (`DOCKREV_AUTH_MODE=forward`)**: the ingress may forward trusted identity headers from the upstream auth system, but Dockrev still decides whether a protected route returns data or `401 auth_required`.
- **Dockrev authorization**: Dockrev reads `DOCKREV_AUTH_ALLOWED_USER` and `DOCKREV_AUTH_ALLOWED_GROUP`; each accepts a single value, and matching either one is enough when both are set. Requests without an acceptable identity return `401 auth_required`, while a confirmed identity that is not an administrator returns `403 forbidden`; under `DOCKREV_AUTH_MODE=oidc` the same boundary is decided from the Dockrev login session instead of headers.
- **Refusals**: the status columns of the protected tables list the common outcomes; `403 forbidden` blocks every feature exactly like `401 auth_required`.
- **Webhook Secret**: requires `X-Dockrev-Webhook-Secret` matching server config.
- **GitHub Signature**: requires `X-Hub-Signature-256`, `X-GitHub-Event`, and `X-GitHub-Delivery`.

---

## Dockrev API (`/api/*`)

### 1) Core

| Method | Path | Auth | Purpose | Key status codes |
| --- | --- | --- | --- | --- |
| GET | `/api/health` | Public | Health probe | `200` |
| GET | `/api/version` | Public | Effective app version | `200` |

### 2) Authentication (present only under `DOCKREV_AUTH_MODE=oidc`)

None of the three routes checks an identity: login must stay reachable anonymously, and logout only clears the session the caller already has.

| Method | Path | Auth | Purpose | Key status codes |
| --- | --- | --- | --- | --- |
| GET | `/api/auth/login` | Public (oidc only) | Redirect to the identity provider with `state`, `nonce`, and a PKCE challenge | `303` |
| GET | `/api/auth/callback` | Public (oidc only) | Verify the authorization code and ID token, store the session, set the cookie | `303` `400` |
| POST | `/api/auth/logout` | Public (oidc only) | Delete the current login session and clear the cookie | `303` |

### 3) Stacks / Services / Version inference

| Method | Path | Auth | Purpose | Key status codes |
| --- | --- | --- | --- | --- |
| GET | `/api/stacks` | Protected | List stacks (with archived filter) | `200` `401` `400` |
| POST | `/api/stacks` | Protected | Manual register endpoint is disabled | `400/405` `401` |
| GET | `/api/stacks/{stack_id}` | Protected | Get stack detail | `200` `404` `401` |
| POST | `/api/stacks/{stack_id}/archive` | Protected | Archive stack | `200` `404` `401` |
| POST | `/api/stacks/{stack_id}/restore` | Protected | Restore stack | `200` `404` `401` |
| POST | `/api/services/{service_id}/archive` | Protected | Archive service | `200` `404` `401` |
| POST | `/api/services/{service_id}/restore` | Protected | Restore service | `200` `404` `401` |
| GET | `/api/services/{service_id}/lifecycle-status` | Protected | Read the service Compose lifecycle state and active service-operation job | `200` `404` `401` |
| POST | `/api/services/{service_id}/lifecycle` | Protected | Create a service start, stop, or restart task | `200` `400` `404` `401` `409` |
| GET | `/api/services/{service_id}/digest-tags` | Protected | Fetch the digest-tags debug view (now snapshot-backed; returns `202 pending` while the snapshot is missing or refreshing) | `200` `202` `404` `401` |
| GET | `/api/services/{service_id}/digest-tags-snapshot` | Protected | Fetch digest-tag snapshot (`202 pending` while the target digest is refreshing) | `200` `202` `404` `401` |
| POST | `/api/services/{service_id}/version-inference/refresh` | Protected | Trigger digest-scoped version inference refresh (`digest` body required) | `202` `400` `404` `401` |
| GET | `/api/version-inference/overview` | Protected | Version inference overview | `200` `401` |
| GET | `/api/version-inference/events` | Protected | Version inference SSE stream | `200` `401` |

### 4) Discovery / Check / Runtime scan / Update

| Method | Path | Auth | Purpose | Key status codes |
| --- | --- | --- | --- | --- |
| POST | `/api/discovery/scan` | Protected | Trigger discovery scan job | `200` `401` |
| GET | `/api/discovery/projects` | Protected | List discovery projects | `200` `401` |
| POST | `/api/discovery/projects/{project}/archive` | Protected | Archive discovery project | `200` `404` `401` |
| POST | `/api/discovery/projects/{project}/restore` | Protected | Restore discovery project | `200` `404` `401` |
| POST | `/api/checks` | Protected | Create check job | `200` `400` `401` `409` |
| POST | `/api/runtime-scans` | Protected | Create runtime scan job | `200` `400` `401` `409` |
| POST | `/api/updates` | Protected | Create update job | `200` `400` `401` `409` |

`GET /api/discovery/projects` returns `active`, `stopped`, `missing`, or `invalid` in `status`. `stopped` means the saved Compose files are readable and valid but no container is currently running; the linked Stack stays unarchived and can use its existing lifecycle start action. Scan jobs expose `stacksStopped` and the `marked_stopped` action. Dockrev auto-archives only when every saved file is `ENOENT`, with reason `auto_archive_compose_files_missing`; partial absence, permission/I-O failures, and parse failures remain visible as `invalid`. Discovery never removes a user archive.

- `POST /api/updates` contract:
  - `scope=service`: requires explicit `serviceId + targetTag + targetDigest + pullTags`.
  - `scope=stack|all`: requires explicit `targets[]`, each entry shaped as `{ serviceId, targetTag, targetDigest, pullTags }`.

- Service lifecycle contract:
  - `GET /api/services/{service_id}/lifecycle-status` returns `state=running|stopped|partial|unknown`, plus `activeJob` for a queued or running update, rollback, or lifecycle task on that service.
  - `POST /api/services/{service_id}/lifecycle` accepts `{ "action": "start" | "stop" | "restart" }`. Compose V2 starts with `up -d --pull never --no-recreate --no-deps`; Compose V1 uses `start`, which only starts an existing container. Neither path pulls an image, replaces an existing container, or starts dependencies. Start is unavailable under Compose V1 when no container exists. Stop and restart use their corresponding Compose commands.
  - Updates, rollbacks, and lifecycle tasks are serialized per service. Conflicts return `409` with `existingJobId`. The Dockrev service does not expose this lifecycle operation.

### 5) Jobs / Events

| Method | Path | Auth | Purpose | Key status codes |
| --- | --- | --- | --- | --- |
| GET | `/api/jobs` | Protected | List jobs | `200` `401` |
| GET | `/api/jobs/events` | Protected | Job SSE stream | `200` `401` |
| GET | `/api/jobs/{job_id}` | Protected | Get single job | `200` `404` `401` |
| GET | `/api/jobs/{job_id}/events` | Protected | Single job SSE stream | `200` `404` `401` |

### 6) Ignores / Service settings / Notifications / Settings

| Method | Path | Auth | Purpose | Key status codes |
| --- | --- | --- | --- | --- |
| GET | `/api/ignores` | Protected | List ignore rules | `200` `401` |
| POST | `/api/ignores` | Protected | Create ignore rule | `200` `400` `401` |
| DELETE | `/api/ignores` | Protected | Delete ignore rule | `200` `400` `401` |
| GET | `/api/services/{service_id}/settings` | Protected | Get service settings | `200` `404` `401` |
| PUT | `/api/services/{service_id}/settings` | Protected | Update service settings | `200` `400` `404` `401` |
| GET | `/api/notifications` | Protected | Read notification settings (`botToken` omitted; `botTokenConfigured` + plain `chatId`) | `200` `401` |
| PUT | `/api/notifications` | Protected | Update notification settings | `200` `400` `401` |
| POST | `/api/notifications/test` | Protected | Send test notification | `200` `400` `401` |
| GET | `/api/settings` | Protected | Get system settings | `200` `401` |
| PUT | `/api/settings` | Protected | Update system settings | `200` `400` `401` |

- Starting `2026-03-05`, downstream payloads emitted by `POST /api/notifications/test` use **v2 (breaking)**:
  - legacy `type/ts/message` fields are removed;
  - new base structure is `schema/kind/sentAt/channel/human/debug`;
  - Web Push adds `title/body` as display-oriented top-level fields for service-worker notifications;
  - rendering is capability-aware: Telegram/Email include code blocks, Web Push is natural-language only (no code blocks).

### 7) GitHub Packages (GHCR) integration

| Method | Path | Auth | Purpose | Key status codes |
| --- | --- | --- | --- | --- |
| GET | `/api/github-packages/settings` | Protected | Read GHCR webhook settings (masked PAT) | `200` `401` |
| PUT | `/api/github-packages/settings` | Protected | Update GHCR webhook settings | `200` `400` `401` |
| GET | `/api/github-packages/repos` | Protected | List tracked repos with paging/filter | `200` `401` |
| POST | `/api/github-packages/repos/selected` | Protected | Set `selected` for a repo | `200` `400` `401` |
| POST | `/api/github-packages/repos/delete` | Protected | Remove tracked repo entry | `200` `400` `401` |
| POST | `/api/github-packages/repos/bulk-selected` | Protected | Bulk update `selected` flags | `200` `400` `401` |
| POST | `/api/github-packages/targets/add` | Protected | Add target input (repo/owner) | `200` `400` `401` |
| POST | `/api/github-packages/targets/remove` | Protected | Remove target input | `200` `400` `401` |
| POST | `/api/github-packages/resolve` | Protected | Resolve input to repo candidates | `200` `400` `401` `422` |
| GET | `/api/github-packages/webhook/overview` | Protected | Aggregated GHCR webhook state (repos + jobs) | `200` `401` |
| GET | `/api/github-packages/webhook/deliveries/events` | Protected | GHCR webhook delivery inbox as an event stream (SSE) | `200` `401` |
| POST | `/api/github-packages/webhook/sync-all` | Protected | Refresh every tracked repo's webhook state (reuses an unfinished job) | `200` `400` `401` |
| POST | `/api/github-packages/webhook/sync-repo` | Protected | Refresh one repo's webhook state (reuses an unfinished job for that repo) | `200` `400` `401` `404` `409` |
| POST | `/api/github-packages/sync` | Protected | Sync webhook state with GitHub | `200` `400` `401` |

#### GHCR webhook deliveries SSE

- `GET /api/github-packages/webhook/deliveries/events` answers `text/event-stream` with the fixed event names `github_packages_delivery_event` and `github_packages_delivery_events_error`.
- Resume with the `afterId` query or `Last-Event-ID`; the server uses the larger of the two as its cursor.
- Without a cursor it tail-follows: it starts at the newest delivery event id and streams only events that arrive afterwards.
- After a delivery or error event, re-request the inbox list so paging, filters, and the summary stay consistent.

### 8) Web Push / Webhooks / Deploy checks

| Method | Path | Auth | Purpose | Key status codes |
| --- | --- | --- | --- | --- |
| POST | `/api/web-push/subscriptions` | Protected | Create/update web push subscription | `200` `400` `401` |
| DELETE | `/api/web-push/subscriptions` | Protected | Delete web push subscription | `200` `400` `401` |
| POST | `/api/webhooks/trigger` | Webhook Secret | External trigger for check/update jobs (`action=update` requires explicit `targets[]`) | `200` `400` `401` |
| POST | `/api/webhooks/github-packages` | GitHub Signature | Receive GH package webhooks and enqueue matching `check.service` jobs, or one discovery fallback when nothing matches | `200` `202` `400` `401` |
| GET | `/api/deploy-check/report` | Protected | Fetch the deploy-check report snapshot; cached responses may include `refreshing=true`, and cache-miss / not-ready states return `202 pending` | `200` `202` `401` |
| POST | `/api/deploy-check/report/refresh` | Protected | Enqueue a deploy-check report refresh and return a `pending` envelope | `202` `401` |
| GET | `/api/deploy-welcome` | Protected | Get deploy welcome status | `200` `401` |
| PUT | `/api/deploy-welcome` | Protected | Update deploy welcome status | `200` `400` `401` |

---

## Supervisor API (default base path `/supervisor`)

| Method | Path | Auth | Purpose | Key status codes |
| --- | --- | --- | --- | --- |
| GET | `/supervisor/health` | Protected | Supervisor health probe (protected) | `200` `401` |
| GET | `/supervisor/version` | Protected | Supervisor metadata (`version` + `repository` + `developerName` + `developerUrl`) | `200` `401` |
| GET | `/supervisor/self-upgrade` | Protected | Read self-upgrade state | `200` `401` |
| POST | `/supervisor/self-upgrade` | Protected | Start self-upgrade (dry-run/apply) | `200` `400` `401` `409` |
| POST | `/supervisor/self-upgrade/rollback` | Protected | Roll back operation | `200` `400` `401` |
| GET | `/supervisor/favicon.png` | Public | UI favicon | `200` |
| GET | `/supervisor/` | Protected | Supervisor web UI | `200` `401` |

- `GET /supervisor/self-upgrade` now includes an optional `request` object (`mode` + `rollbackOnFailure`) while `state=running`, so the UI can restore which action button is actively running after refresh. The field may be omitted for idle/legacy states.

---

## Request examples

### Trigger all-scope check

```bash
curl -X POST \
  -H 'Content-Type: application/json' \
  -H 'X-Forwarded-User: ops' \
  -d '{"scope":"all"}' \
  http://127.0.0.1:50883/api/checks
```

### Trigger update from external webhook

```bash
curl -X POST \
  -H 'Content-Type: application/json' \
  -H 'X-Dockrev-Webhook-Secret: change-me' \
  -d '{"action":"update","scope":"stack","stackId":"stk_xxx","targets":[{"serviceId":"svc_web","targetTag":"latest","targetDigest":"sha256:abc123","pullTags":["v1.1.2"]}],"allowArchMismatch":false,"backupMode":"inherit"}' \
  http://127.0.0.1:50883/api/webhooks/trigger
```

> Note: `POST /api/webhooks/trigger` rejects legacy `action=update` payloads that omit `targets[]` with `400 invalid_argument`.
> webhook update also supports `scope=service`, but you must still provide `serviceId` and a matching `{ serviceId, targetTag, targetDigest, pullTags }` entry inside `targets[]`.

### Read supervisor state

### List jobs with cursor pagination

`GET /api/jobs` accepts an opaque `cursor`, `limit` (default `100`, maximum `200`), comma-separated `type`, `status`, `stackId`, and `serviceId`. Results are stably ordered by `createdAt DESC, id DESC` and include `nextCursor` when another page exists. Invalid cursors return `400 invalid_jobs_cursor`.

```bash
curl -H 'X-Forwarded-User: ops' \
  http://127.0.0.1:50883/supervisor/self-upgrade
```
