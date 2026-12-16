use anyhow::Result;

/// Dockrev-owned login sessions.
///
/// The column set is deliberately minimal because the supervisor opens this table read-only with
/// its own connection. Any consumer must derive validity with
/// `dockrev_common::auth_session::is_active` instead of inventing its own window.
pub(super) fn ensure_schema(conn: &rusqlite::Connection) -> Result<()> {
    conn.execute_batch(
        r#"
CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  issuer TEXT NOT NULL,
  subject TEXT NOT NULL,
  username TEXT,
  groups_json TEXT NOT NULL,
  avatar_url TEXT,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_last_seen_at ON auth_sessions (last_seen_at);
"#,
    )?;
    Ok(())
}
