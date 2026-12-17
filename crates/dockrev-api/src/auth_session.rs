//! Dockrev-owned login sessions: the record shape plus the cookie plumbing.
//!
//! The token derivation and the expiry windows come from `dockrev_common::auth_session` so the
//! supervisor validates the same rows with the same rules.

use axum::http::{HeaderMap, HeaderValue, header};
use dockrev_common::auth_session as common;
use time::OffsetDateTime;

use crate::authz::IdentityAssertion;
use crate::error::ApiError;
use crate::oidc::LoginIdentity;
use crate::state::AppState;

pub use dockrev_common::auth_session::{format_timestamp, hash_token, needs_touch, now};

pub const SESSION_COOKIE: &str = common::SESSION_COOKIE;

/// Ties a pending login to the browser that started it, so a callback captured from another
/// browser cannot install that browser's identity here.
pub const LOGIN_STATE_COOKIE: &str = "dockrev_login_state";
const LOGIN_STATE_PATH: &str = "/api/auth";

#[derive(Clone, Debug)]
pub struct AuthSessionRecord {
    pub token_hash: String,
    pub issuer: String,
    pub subject: String,
    pub username: Option<String>,
    pub groups: Vec<String>,
    pub avatar_url: Option<String>,
    pub created_at: String,
    pub last_seen_at: String,
}

impl AuthSessionRecord {
    pub fn assertion(&self) -> IdentityAssertion {
        IdentityAssertion {
            user: self.username.clone(),
            groups: self.groups.clone(),
            avatar_url: self.avatar_url.clone(),
            // The row exists only because the identity provider answered for this visitor.
            confirmed: true,
        }
    }

    pub fn is_active(&self, at: OffsetDateTime) -> bool {
        common::is_active(&self.created_at, &self.last_seen_at, at)
    }
}

/// Creates a session for a verified identity and returns the token for the browser.
///
/// Only the hash is stored, so a database reader cannot mint cookies.
pub async fn issue(state: &AppState, identity: &LoginIdentity) -> Result<String, ApiError> {
    let token = common::new_token()
        .ok_or_else(|| ApiError::internal("failed to generate a session token"))?;
    let now = common::now();
    let created_at = common::format_timestamp(now)
        .ok_or_else(|| ApiError::internal("failed to format the session timestamp"))?;
    let record = AuthSessionRecord {
        token_hash: common::hash_token(&token),
        issuer: state
            .oidc
            .as_ref()
            .map(|oidc| oidc.issuer().to_string())
            .unwrap_or_default(),
        subject: identity.subject.clone(),
        username: identity.user.clone(),
        groups: identity.groups.clone(),
        avatar_url: identity.avatar_url.clone(),
        created_at: created_at.clone(),
        last_seen_at: created_at,
    };
    state
        .db
        .insert_auth_session(record)
        .await
        .map_err(|error| ApiError::internal(error.to_string()))?;
    if let Some(cutoff) = common::format_timestamp(common::idle_cutoff(now)) {
        // Best effort: expired rows are ignored on read anyway.
        let _ = state.db.delete_idle_auth_sessions(&cutoff).await;
    }
    Ok(token)
}

/// The raw session token presented by the browser, if any.
pub fn cookie_token(headers: &HeaderMap) -> Option<String> {
    read_cookie(headers, SESSION_COOKIE)
}

pub fn read_cookie(headers: &HeaderMap, name: &str) -> Option<String> {
    headers.get_all(header::COOKIE).iter().find_map(|value| {
        let raw = value.to_str().ok()?;
        raw.split(';').find_map(|pair| {
            let (key, value) = pair.split_once('=')?;
            (key.trim() == name)
                .then(|| value.trim().to_string())
                .filter(|value| !value.is_empty())
        })
    })
}

pub fn set_cookie_value(token: &str) -> HeaderValue {
    let value = format!(
        "{SESSION_COOKIE}={token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age={}",
        common::SESSION_ABSOLUTE_SECONDS
    );
    HeaderValue::from_str(&value).expect("session cookie value is header safe")
}

pub fn clear_cookie_value() -> HeaderValue {
    HeaderValue::from_str(&format!(
        "{SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"
    ))
    .expect("cleared session cookie value is header safe")
}

/// The login state this browser started, if it started one.
pub fn login_state(headers: &HeaderMap) -> Option<String> {
    read_cookie(headers, LOGIN_STATE_COOKIE)
}

/// Scoped to the login routes: a state cookie has no business travelling with API calls.
pub fn set_login_state_cookie(state: &str) -> HeaderValue {
    let value = format!(
        "{LOGIN_STATE_COOKIE}={state}; Path={LOGIN_STATE_PATH}; HttpOnly; Secure; SameSite=Lax; Max-Age={}",
        common::SESSION_ABSOLUTE_SECONDS.min(600)
    );
    HeaderValue::from_str(&value).expect("login state cookie value is header safe")
}

pub fn clear_login_state_cookie() -> HeaderValue {
    HeaderValue::from_str(&format!(
        "{LOGIN_STATE_COOKIE}=; Path={LOGIN_STATE_PATH}; HttpOnly; Secure; SameSite=Lax; Max-Age=0"
    ))
    .expect("cleared login state cookie value is header safe")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn headers_with_cookie(raw: &str) -> HeaderMap {
        let mut headers = HeaderMap::new();
        headers.insert(header::COOKIE, HeaderValue::from_str(raw).unwrap());
        headers
    }

    #[test]
    fn extracts_the_session_token_from_a_cookie_header() {
        let headers = headers_with_cookie("theme=dark; dockrev_session=abc123; other=1");
        assert_eq!(cookie_token(&headers).as_deref(), Some("abc123"));
    }

    #[test]
    fn ignores_unrelated_and_empty_cookies() {
        assert_eq!(cookie_token(&headers_with_cookie("theme=dark")), None);
        assert_eq!(cookie_token(&headers_with_cookie("dockrev_session=")), None);
        assert_eq!(cookie_token(&HeaderMap::new()), None);
    }

    #[test]
    fn the_login_state_cookie_is_scoped_to_the_login_routes() {
        let value = set_login_state_cookie("state-1")
            .to_str()
            .unwrap()
            .to_string();
        assert!(value.starts_with("dockrev_login_state=state-1"));
        assert!(value.contains("Path=/api/auth"));
        assert!(value.contains("HttpOnly"));
        assert!(value.contains("Secure"));
        assert!(value.contains("SameSite=Lax"));
        assert!(value.contains("Max-Age=600"));
    }

    #[test]
    fn the_login_state_is_read_back_only_from_its_own_cookie() {
        let headers = headers_with_cookie("dockrev_session=token; dockrev_login_state=state-1");
        assert_eq!(login_state(&headers).as_deref(), Some("state-1"));
        assert_eq!(
            login_state(&headers_with_cookie("dockrev_session=token")),
            None
        );
    }

    #[test]
    fn cookie_attributes_are_http_only_secure_and_scoped_to_root() {
        let value = set_cookie_value("token").to_str().unwrap().to_string();
        assert!(value.contains("HttpOnly"));
        assert!(value.contains("Secure"));
        assert!(value.contains("SameSite=Lax"));
        assert!(value.contains("Path=/"));
        assert!(value.starts_with("dockrev_session=token"));
    }
}
