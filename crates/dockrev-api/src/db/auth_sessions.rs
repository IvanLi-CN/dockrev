use rusqlite::OptionalExtension as _;

use super::*;
use crate::auth_session::AuthSessionRecord;

impl Db {
    pub async fn insert_auth_session(&self, record: AuthSessionRecord) -> anyhow::Result<()> {
        let groups_json =
            serde_json::to_string(&record.groups).context("serialize auth session groups")?;
        self.call(move |conn| {
            conn.execute(
                r#"
INSERT INTO auth_sessions (
  token_hash, issuer, subject, username, groups_json, avatar_url, created_at, last_seen_at
) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
"#,
                params![
                    record.token_hash,
                    record.issuer,
                    record.subject,
                    record.username,
                    groups_json,
                    record.avatar_url,
                    record.created_at,
                    record.last_seen_at,
                ],
            )?;
            Ok(())
        })
        .await
        .context("insert auth session")
    }

    pub async fn load_auth_session(
        &self,
        token_hash: &str,
    ) -> anyhow::Result<Option<AuthSessionRecord>> {
        let token_hash = token_hash.to_string();
        self.call(move |conn| {
            Ok(conn
                .query_row(
                    r#"
SELECT token_hash, issuer, subject, username, groups_json, avatar_url, created_at, last_seen_at
FROM auth_sessions
WHERE token_hash = ?1
"#,
                    params![token_hash],
                    |row| {
                        let groups_json: String = row.get(4)?;
                        let groups: Vec<String> = match serde_json::from_str(&groups_json) {
                            Ok(groups) => groups,
                            Err(error) => {
                                // Fail closed, but leave a trace: without one a corrupted row looks
                                // exactly like a genuine group mismatch to the administrator.
                                tracing::warn!(
                                    error = %error,
                                    "ignoring an unreadable stored session group list"
                                );
                                Vec::new()
                            }
                        };
                        Ok(AuthSessionRecord {
                            token_hash: row.get(0)?,
                            issuer: row.get(1)?,
                            subject: row.get(2)?,
                            username: row.get(3)?,
                            groups,
                            avatar_url: row.get(5)?,
                            created_at: row.get(6)?,
                            last_seen_at: row.get(7)?,
                        })
                    },
                )
                .optional()?)
        })
        .await
        .context("load auth session")
    }

    pub async fn touch_auth_session(
        &self,
        token_hash: &str,
        last_seen_at: &str,
    ) -> anyhow::Result<()> {
        let token_hash = token_hash.to_string();
        let last_seen_at = last_seen_at.to_string();
        self.call(move |conn| {
            conn.execute(
                "UPDATE auth_sessions SET last_seen_at = ?2 WHERE token_hash = ?1",
                params![token_hash, last_seen_at],
            )?;
            Ok(())
        })
        .await
        .context("touch auth session")
    }

    pub async fn delete_auth_session(&self, token_hash: &str) -> anyhow::Result<()> {
        let token_hash = token_hash.to_string();
        self.call(move |conn| {
            conn.execute(
                "DELETE FROM auth_sessions WHERE token_hash = ?1",
                params![token_hash],
            )?;
            Ok(())
        })
        .await
        .context("delete auth session")
    }

    /// Drops sessions that are past their idle window; the absolute lifetime is enforced on read.
    ///
    /// The comparison runs on the stored text, and two RFC 3339 values inside the same second order
    /// by their subsecond digits: a stamp that carries a fraction sorts before one that does not, so
    /// the text order can be wrong in either direction within that second. The window is cleanup
    /// only and the read path parses the stamps, so the worst case is a dead row surviving, or a live
    /// row being dropped, by less than a second at the boundary.
    pub async fn delete_idle_auth_sessions(&self, idle_cutoff: &str) -> anyhow::Result<usize> {
        let idle_cutoff = idle_cutoff.to_string();
        self.call(move |conn| {
            let removed = conn.execute(
                "DELETE FROM auth_sessions WHERE last_seen_at < ?1",
                params![idle_cutoff],
            )?;
            Ok(removed)
        })
        .await
        .context("delete idle auth sessions")
    }
}
