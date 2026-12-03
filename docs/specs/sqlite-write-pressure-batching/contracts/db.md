# SQLite write-pressure contract

This contract extends the baseline SQLite runtime requirements in [`../../overview-homepage-nav/contracts/db.md`](../../overview-homepage-nav/contracts/db.md). The baseline `foreign_keys`, `journal_mode=WAL` and `busy_timeout` requirements remain authoritative.

## Claim path

- `claim_next_queued_job_by_type` MUST run a read-only `EXISTS` check for `type = ?1 AND status = 'queued'` before opening `BEGIN IMMEDIATE`.
- An empty queue MUST return `Ok(None)` without a write transaction.
- A non-empty queue MUST keep the existing FIFO order (`created_at ASC, id ASC`) and the `idx_jobs_type_status_created_at_id` index contract from [job-queue-claim-performance](../../job-queue-claim-performance/SPEC.md).
- GHCR and repo-link idle loops MUST poll no faster than `1000ms` with jitter; worker count and public job semantics remain unchanged.

## Progress persistence

- One progress tick that emits a durable event MUST update `jobs.summary_json.progress` and insert one `job_logs` event row in the same SQLite transaction. Repo-link backfill remains summary-only and MUST NOT synthesize an event.
- A terminal job (`success`, `failed`, `cancelled`, `rolled_back`) MUST NOT receive a progress summary update or a progress event insert.
- All progress entry points (operations, discovery, runtime scan, cleanup, GHCR support) MUST use the same atomic DB method. The in-memory live hub and SSE delivery order remain unchanged.

## SQLite runtime PRAGMAs

In addition to the overview-homepage-nav baseline, application startup MUST execute:

```sql
PRAGMA synchronous = NORMAL;
PRAGMA cache_size = -65536;
PRAGMA mmap_size = 268435456;
PRAGMA journal_size_limit = 67108864;
```

- `synchronous=NORMAL` is an explicit durability tradeoff: WAL remains application-crash safe, while host power loss or kernel crash may lose recent transactions.
- `journal_size_limit` takes effect only after a checkpoint; it does not by itself shrink an existing WAL.

## Maintenance

- `PRAGMA optimize` MUST run after startup migrations and periodically thereafter.
- `PRAGMA wal_checkpoint(TRUNCATE)` MUST run only when no `queued` or `running` job exists.
- Automatic `VACUUM` MUST NOT run; page reclamation remains an operator maintenance action, consistent with [job-history-retention-pagination](../../job-history-retention-pagination/SPEC.md).
