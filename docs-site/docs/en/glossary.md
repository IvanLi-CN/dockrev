---
title: Glossary
description: Core terms used in Dockrev documentation.
---

# Glossary

- **Discovery**: Scan compose projects and sync them into Dockrev.
- **Check**: Evaluate current image and candidate versions.
- **Update / Apply**: Perform actual service updates.
- **Dry-run**: Validate update intent without changing runtime.
- **Job**: An asynchronous execution record.
- **Scope**: Target range (`all` / `stack` / `service`).
- **Resolved Tag**: Inferred tag mapped from digest.
- **Supervisor**: Self-upgrade executor and console.
- **Auth scheme**: The identity source declared by `DOCKREV_AUTH_MODE` (`forward`, `oidc`, or `public`); one per deployment.
- **Forward Auth**: One auth scheme (`DOCKREV_AUTH_MODE=forward`); authentication happens at the proxy and Dockrev authorizes from trusted injected headers.
- **GHCR Webhook**: GitHub package event callback used to trigger discovery.
