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
            conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")?;
            Ok(())
        })
        .await
    }
}
