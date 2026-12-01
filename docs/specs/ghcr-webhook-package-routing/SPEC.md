# Dockrev：GHCR Webhook package 目标解析

> This file is the durable topic requirements contract. Current implementation facts belong in `IMPLEMENTATION.md`; lifecycle and change references belong in `HISTORY.md`.

## Context and Scope

- Context: GHCR package webhook deliveries must route to managed services even when the GitHub repository name differs from the GHCR image repository name.
- In scope: package identity derivation, routing precedence, non-container package handling, and the additive routing audit fields on webhook-triggered jobs.
- Out of scope: check/discovery job scheduling, reuse, notification, update execution, webhook registration/audit lifecycle, GHCR maintenance UI, explicit repository-to-image alias configuration, and discovery fallback reconciliation of Compose config-file variants.

## Terms and Interfaces

- `GHCR package identity`: the normalized container registry repository named by a GitHub package event's `package.namespace` and `package.name`, rendered as `ghcr.io/<namespace>/<name>` in lowercase.
- `GHCR repository identity`: the normalized container registry repository inferred from a GitHub repository's `owner/name`, rendered as `ghcr.io/<owner>/<repo>` in lowercase; it is the legacy routing identity.
- `webhook service match`: the active, unarchived services whose normalized image repository equals a delivery's GHCR package identity, or its GHCR repository identity when package identity is unavailable.
- Interface: `POST /api/webhooks/github-packages` routing behavior and the `summary_json` fields of webhook-triggered check/discovery jobs.

## Requirements

### REQ-GHWR-001

- The system MUST derive a GHCR package identity for `package` events whose `package_type` is `container` (or whose `ecosystem` is `CONTAINER`, case-insensitive), using `package.namespace` with fallbacks to `package.owner.login` and `repository.owner.login`, and `package.name`.
- Inputs: an authenticated `package` webhook payload with a container package object.
- Outputs: a lowercased `ghcr.io/<namespace>/<name>` package identity, or an explicit unavailable state when the required fields are absent.

### REQ-GHWR-002

- When a GHCR package identity is available, the system MUST use it as the authoritative routing identity: it MUST enqueue `check.service` for every active, unarchived service whose normalized image repository equals that identity, and when none match it MUST use discovery fallback with reason `package_no_service_match`.
- Inputs: an available package identity and the active managed services.
- Outputs: zero or more service check jobs, or one discovery fallback job; repository identity matching MUST NOT be attempted in this case.

### REQ-GHWR-003

- When package identity is unavailable because the payload has no package object, no package name/namespace, or an unknown package type, the system MUST retain GHCR repository identity matching for backward compatibility, and MUST use discovery fallback with reason `no_managed_service_match` when none match.
- Inputs: a package delivery without a usable container package identity.
- Outputs: zero or more service check jobs, or one discovery fallback job.

### REQ-GHWR-004

- A package event that explicitly identifies a non-container package MUST NOT match container services and MUST NOT create a check or discovery job; it MUST be recorded as `decision=ignored` with reason `non_container_package`.
- Inputs: a package event whose `package_type` or `ecosystem` is explicitly non-container.
- Outputs: a delivery record only, with no job.

### REQ-GHWR-005

- Webhook-triggered job summaries MUST include `matchedBy` (`package` or `repository`), `packageKey`, and `repoKey`, and MUST preserve the existing `source`, `repo`, `deliveryId`, `matchedServiceIds`, `fallbackUsed`, `fallbackReason`, and `reusedJobIds` fields.
- Inputs: a routed package delivery.
- Outputs: additive, backward-compatible summary fields on the check or discovery job.

### REQ-GHWR-006

- The routing change MUST preserve existing delivery deduplication and job reuse semantics: the same delivery MUST NOT create duplicate jobs, and an existing queued or running service check or discovery fallback MUST be reused.
- Inputs: duplicate deliveries or deliveries arriving while a relevant job is queued/running.
- Outputs: no additional job; the existing job identity is retained.

### REQ-GHWR-007

- The routing change MUST NOT alter candidate detection, update execution, notification delivery, webhook registration state, or the GHCR maintenance page.
- Inputs: the same webhook and service state.
- Outputs: existing candidate, update, notification, and registration behaviors remain unchanged except for the additive routing audit fields.

## Verification

### VER-GHWR-001

- Method: API integration test with a repository `acme/mono`, a container package `mono-api`, and one service image `ghcr.io/acme/mono-api`.
- covers: `REQ-GHWR-001`, `REQ-GHWR-002`
- Pass condition: exactly one `check.service` job is created, the summary has `matchedBy=package` and `packageKey=ghcr.io/acme/mono-api`, and `fallbackUsed=false`.

### VER-GHWR-002

- Method: API integration test with the same repository and two services, `mono-api` and `mono-worker`.
- covers: `REQ-GHWR-002`
- Pass condition: a `mono-worker` package delivery checks only the worker service and does not check the api service.

### VER-GHWR-003

- Method: API integration test with an available package identity that matches no active service.
- covers: `REQ-GHWR-002`
- Pass condition: one discovery fallback job is created with `fallbackReason=package_no_service_match`; no repository identity check is attempted.

### VER-GHWR-004

- Method: API integration test with a payload that has no package object, a repository `acme/web`, and a service image `ghcr.io/acme/web`.
- covers: `REQ-GHWR-003`
- Pass condition: the service check is enqueued with `matchedBy=repository`; a zero-match variant creates discovery fallback with `fallbackReason=no_managed_service_match`.

### VER-GHWR-005

- Method: API integration test with an npm or other explicitly non-container package event.
- covers: `REQ-GHWR-004`
- Pass condition: the delivery is recorded as `ignored` with reason `non_container_package`, and no check or discovery job is created.

### VER-GHWR-006

- Method: Existing webhook delivery deduplication and pending job reuse tests, extended with the new summary fields.
- covers: `REQ-GHWR-005`, `REQ-GHWR-006`
- Pass condition: duplicate delivery and already-queued service/discovery cases create no additional job, and the summary retains the routing audit fields.

### VER-GHWR-007

- Method: Existing candidate, update, notification, webhook registration, and GHCR maintenance tests.
- covers: `REQ-GHWR-007`
- Pass condition: no behavior change outside the additive routing audit fields.

## Related ADRs

None

## Visual Evidence

- None

## References

- `./IMPLEMENTATION.md`
- `./HISTORY.md`
- `../z3mw5-ghcr-webhook-service-check/SPEC.md`
