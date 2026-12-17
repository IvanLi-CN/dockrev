//! Session primitives shared by the API and the supervisor.
//!
//! Both binaries validate the same rows of the `auth_sessions` table, so the cookie name, the
//! token derivation and the expiry windows live here instead of being re-derived on each side.

use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use ring::digest;
use ring::rand::{SecureRandom as _, SystemRandom};
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

/// Cookie that carries the session token to the browser.
pub const SESSION_COOKIE: &str = "dockrev_session";
/// Hard lifetime of a session, counted from when it was created.
pub const SESSION_ABSOLUTE_SECONDS: i64 = 7 * 24 * 60 * 60;
/// Lifetime of a session since its last authorized request.
pub const SESSION_IDLE_SECONDS: i64 = 12 * 60 * 60;
/// Minimum gap between two `last_seen_at` writes for the same session.
pub const SESSION_TOUCH_SECONDS: i64 = 5 * 60;

/// The `auth_sessions` table as every consumer sees it.
///
/// The API owns the migration, but the supervisor opens the same rows read-only and its tests
/// build the table directly, so one definition keeps all three in step.
pub const SESSION_SCHEMA_SQL: &str = r#"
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
"#;

/// Creates a new opaque session token. Only the hash is ever stored.
pub fn new_token() -> Option<String> {
    let mut bytes = [0u8; 32];
    SystemRandom::new().fill(&mut bytes).ok()?;
    Some(URL_SAFE_NO_PAD.encode(bytes))
}

/// Derives the stored lookup key for a session token.
pub fn hash_token(token: &str) -> String {
    hex::encode(digest::digest(&digest::SHA256, token.as_bytes()).as_ref())
}

pub fn parse_timestamp(raw: &str) -> Option<OffsetDateTime> {
    OffsetDateTime::parse(raw, &Rfc3339).ok()
}

pub fn format_timestamp(value: OffsetDateTime) -> Option<String> {
    value.format(&Rfc3339).ok()
}

pub fn now() -> OffsetDateTime {
    OffsetDateTime::now_utc()
}

/// A session is usable while it is inside its absolute lifetime and has not been idle for too long.
pub fn is_active(created_at: &str, last_seen_at: &str, at: OffsetDateTime) -> bool {
    let Some(created_at) = parse_timestamp(created_at) else {
        return false;
    };
    let Some(last_seen_at) = parse_timestamp(last_seen_at) else {
        return false;
    };
    at < created_at + time::Duration::seconds(SESSION_ABSOLUTE_SECONDS)
        && at < last_seen_at + time::Duration::seconds(SESSION_IDLE_SECONDS)
}

/// Whether an authorized request should move `last_seen_at` forward.
pub fn needs_touch(last_seen_at: &str, at: OffsetDateTime) -> bool {
    parse_timestamp(last_seen_at).is_some_and(|last_seen_at| {
        at - last_seen_at >= time::Duration::seconds(SESSION_TOUCH_SECONDS)
    })
}

/// Cutoff below which a row is past its idle window and can be removed.
///
/// Absolute expiry is enforced on read by `is_active`; a row past it becomes deletable through this
/// cutoff once its idle window also lapses.
pub fn idle_cutoff(at: OffsetDateTime) -> OffsetDateTime {
    at - time::Duration::seconds(SESSION_IDLE_SECONDS)
}

#[cfg(test)]
mod tests {
    use super::*;

    const CREATED: &str = "2026-01-01T00:00:00Z";

    #[test]
    fn hashes_tokens_to_distinct_hex_digests() {
        let first = new_token().unwrap();
        let second = new_token().unwrap();
        assert_ne!(first, second);
        assert_eq!(hash_token(&first).len(), 64);
        assert_ne!(hash_token(&first), hash_token(&second));
    }

    #[test]
    fn session_expires_after_the_idle_window() {
        let created = parse_timestamp(CREATED).unwrap();
        assert!(is_active(
            CREATED,
            CREATED,
            created + time::Duration::hours(11)
        ));
        assert!(!is_active(
            CREATED,
            CREATED,
            created + time::Duration::hours(12)
        ));
    }

    #[test]
    fn session_expires_at_the_absolute_lifetime_while_seen_recently() {
        let created = parse_timestamp(CREATED).unwrap();
        let recently_seen = format_timestamp(created + time::Duration::days(7)).unwrap();
        assert!(!is_active(
            CREATED,
            &recently_seen,
            created + time::Duration::days(7)
        ));
        let active_seen = format_timestamp(created + time::Duration::days(6)).unwrap();
        assert!(is_active(
            CREATED,
            &active_seen,
            created + time::Duration::days(6) + time::Duration::hours(1)
        ));
    }

    #[test]
    fn unparsable_timestamps_are_never_active() {
        assert!(!is_active("nope", CREATED, now()));
    }

    #[test]
    fn touch_is_throttled() {
        let created = parse_timestamp(CREATED).unwrap();
        assert!(!needs_touch(CREATED, created + time::Duration::minutes(4)));
        assert!(needs_touch(CREATED, created + time::Duration::minutes(5)));
    }
}
