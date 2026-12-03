use rusqlite::OptionalExtension as _;

use super::Db;

impl Db {
    pub async fn has_active_jobs(&self) -> anyhow::Result<bool> {
        self.call(|conn| {
            Ok(conn
                .query_row(
                    "SELECT 1 FROM jobs WHERE status IN ('queued', 'running') LIMIT 1",
                    [],
                    |_| Ok(()),
                )
                .optional()?
                .is_some())
        })
        .await
    }

    pub async fn optimize(&self) -> anyhow::Result<()> {
        self.call(|conn| {
            conn.execute_batch("PRAGMA optimize;")?;
            Ok(())
        })
        .await
    }

    pub async fn wal_checkpoint_truncate(&self) -> anyhow::Result<()> {
        self.call(|conn| {
            let active = conn
                .query_row(
                    "SELECT 1 FROM jobs WHERE status IN ('queued', 'running') LIMIT 1",
                    [],
                    |_| Ok(()),
                )
                .optional()?
                .is_some();
            if active {
                return Ok(());
            }
            let (busy, log, checkpointed): (i64, i64, i64) =
                conn.query_row("PRAGMA wal_checkpoint(TRUNCATE);", [], |row| {
                    Ok((row.get(0)?, row.get(1)?, row.get(2)?))
                })?;
            if busy != 0 {
                tracing::warn!(
                    busy,
                    log,
                    checkpointed,
                    "wal_checkpoint(TRUNCATE) was blocked; WAL not truncated"
                );
            }
            Ok(())
        })
        .await
    }
}
