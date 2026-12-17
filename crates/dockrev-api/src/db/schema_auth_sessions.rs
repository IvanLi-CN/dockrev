use anyhow::Result;

use dockrev_common::auth_session;

/// Dockrev-owned login sessions.
///
/// The column set is deliberately minimal because the supervisor opens this table read-only with
/// its own connection. Any consumer must derive validity with
/// `dockrev_common::auth_session::is_active` instead of inventing its own window.
pub(super) fn ensure_schema(conn: &rusqlite::Connection) -> Result<()> {
    conn.execute_batch(auth_session::SESSION_SCHEMA_SQL)?;
    Ok(())
}
