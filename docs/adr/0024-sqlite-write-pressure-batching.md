# Keep SQLite and Batch Job Writes Under Pressure

## Status

Accepted for implementation.

## Context

Dockrev runs on a single `tokio-rusqlite` connection. On server 101, the main database reached 589MB with a 76MB WAL while eight idle GHCR and repo-link workers polled every 400–750ms and opened `BEGIN IMMEDIATE` even when no job was queued. A progress tick wrote `jobs.summary_json` and inserted a `job_logs` event as two separate transactions. A GitHub package delivery then exceeded GitHub's 10s timeout and was lost, leaving `token-ne-api` without the post-alias check.

The claim SQL itself measured 0.01–1.6ms; the observed 2.7–5.1s claim latency came from the shared connection queue. Adding a generic in-memory KV cache would not reduce writes and would risk stale `jobs`, `services`, or candidate state. Redb is also single-writer and would require rewriting the query layer without removing the queue. PostgreSQL would introduce a new operational dependency before the access patterns are fixed.

## Decision

Dockrev keeps SQLite and treats write pressure as an access-pattern problem:

1. Empty claims perform a read-only `EXISTS` check before `BEGIN IMMEDIATE`; idle polling is bounded at `1000ms` with jitter.
2. A progress tick updates `jobs.summary_json` and inserts its `job_logs` event in one transaction. Terminal jobs reject late progress writes.
3. The main connection applies `synchronous=NORMAL`, `cache_size=-65536`, `mmap_size=268435456`, and `journal_size_limit=67108864`; `PRAGMA optimize` and idle `wal_checkpoint(TRUNCATE)` are explicit maintenance steps.
4. A generic KV cache, `job_logs` split, and read connection pool remain out of scope for this change. They may be evaluated after the write path is measured again.

## Consequences

- The single writer remains, so write serialization is not eliminated; the change reduces empty write transactions and commit amplification.
- `synchronous=NORMAL` accepts possible loss of recent transactions on host power loss or kernel crash; application-crash consistency is preserved.
- `wal_checkpoint(TRUNCATE)` can briefly block the single connection, so it is skipped while jobs are queued or running.
- No schema migration, redb migration, or PostgreSQL deployment is part of this decision.

## References

- [SQLite write pressure spec](../specs/sqlite-write-pressure-batching/SPEC.md)
- [job queue claim performance](../specs/job-queue-claim-performance/SPEC.md)
- [overview homepage SQLite runtime PRAGMAs](../specs/overview-homepage-nav/contracts/db.md)
