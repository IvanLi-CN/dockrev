use std::path::Path;
use std::sync::{Arc, Mutex};

use axum::http::{HeaderMap, HeaderName};
use rusqlite::{Connection, OpenFlags, OptionalExtension as _};

use dockrev_common::auth::AuthScheme;
use dockrev_common::auth_session as session;

use super::{App, errors::ApiError};

/// Reads Dockrev login sessions from the shared database.
///
/// The console must stay reachable while the API restarts, which is exactly when a
/// self-upgrade happens, so this never asks the API to validate a session.
#[derive(Clone, Default)]
pub(crate) struct SessionStore {
    connection: Arc<Mutex<Option<Connection>>>,
}

/// The identity a stored session proves: its username and groups.
type SessionIdentity = (Option<String>, Vec<String>);

impl SessionStore {
    fn active_identity(
        &self,
        path: &Path,
        token_hash: &str,
    ) -> Result<Option<SessionIdentity>, ApiError> {
        let mut guard = self
            .connection
            .lock()
            .map_err(|_| ApiError::auth_required())?;
        if guard.is_none() {
            let connection = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)
                .map_err(|error| {
                    tracing::error!(
                        path = %path.display(),
                        error = %error,
                        "cannot open the Dockrev database for session lookups"
                    );
                    ApiError::auth_required()
                })?;
            *guard = Some(connection);
        }
        let connection = guard.as_ref().expect("connection was just initialised");

        let row = connection
            .query_row(
                r#"
SELECT username, groups_json, created_at, last_seen_at
FROM auth_sessions
WHERE token_hash = ?1
"#,
                [token_hash],
                |row| {
                    Ok((
                        row.get::<_, Option<String>>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, String>(3)?,
                    ))
                },
            )
            .optional()
            .map_err(|error| {
                tracing::error!(error = %error, "Dockrev session lookup failed");
                ApiError::auth_required()
            })?;

        let Some((username, groups_json, created_at, last_seen_at)) = row else {
            return Ok(None);
        };
        if !session::is_active(&created_at, &last_seen_at, session::now()) {
            return Ok(None);
        }
        Ok(Some((
            username,
            serde_json::from_str::<Vec<String>>(&groups_json).unwrap_or_default(),
        )))
    }
}

pub(crate) fn require_user(app: &App, headers: &HeaderMap) -> Result<String, ApiError> {
    match app.cfg.auth_scheme {
        AuthScheme::Public => Ok("public".to_string()),
        AuthScheme::Forward => require_forward_user(app, headers),
        AuthScheme::Oidc => require_session_user(app, headers),
    }
}

fn require_forward_user(app: &App, headers: &HeaderMap) -> Result<String, ApiError> {
    let user = read_header_value(headers, &app.cfg.auth_forward_header_name);
    let groups = read_groups(headers, &app.cfg.auth_group_header_name);
    let allowlist_configured =
        app.cfg.auth_allowed_user.is_some() || app.cfg.auth_allowed_group.is_some();
    if let Some(current_user) = user.as_deref()
        && app.cfg.auth_allowed_user.as_deref() == Some(current_user)
    {
        return Ok(current_user.to_string());
    }
    if let Some(allowed_group) = app.cfg.auth_allowed_group.as_deref()
        && groups.iter().any(|group| group == allowed_group)
    {
        return Ok(user.unwrap_or_else(|| format!("group:{allowed_group}")));
    }
    if app.cfg.auth_allow_anonymous_in_dev && !allowlist_configured {
        return Ok(user.unwrap_or_else(|| "anonymous".to_string()));
    }
    if !allowlist_configured {
        return Err(ApiError::auth_required());
    }
    if user.is_none() && groups.is_empty() {
        return Err(ApiError::auth_required());
    }
    Err(ApiError::forbidden())
}

pub(crate) fn require_session_user(app: &App, headers: &HeaderMap) -> Result<String, ApiError> {
    let token =
        read_cookie(headers, session::SESSION_COOKIE).ok_or_else(ApiError::auth_required)?;
    let Some((user, groups)) = app
        .sessions
        .active_identity(&app.cfg.auth_db_path, &session::hash_token(&token))?
    else {
        return Err(ApiError::auth_required());
    };

    if app.cfg.auth_allowed_user.is_none() && app.cfg.auth_allowed_group.is_none() {
        return Err(ApiError::auth_required());
    }
    if let Some(current_user) = user.as_deref()
        && app.cfg.auth_allowed_user.as_deref() == Some(current_user)
    {
        return Ok(current_user.to_string());
    }
    if let Some(allowed_group) = app.cfg.auth_allowed_group.as_deref()
        && groups.iter().any(|group| group == allowed_group)
    {
        return Ok(user.unwrap_or_else(|| format!("group:{allowed_group}")));
    }
    Err(ApiError::forbidden())
}

fn read_cookie(headers: &HeaderMap, name: &str) -> Option<String> {
    headers
        .get_all(axum::http::header::COOKIE)
        .iter()
        .find_map(|value| {
            let raw = value.to_str().ok()?;
            raw.split(';').find_map(|pair| {
                let (key, value) = pair.split_once('=')?;
                (key.trim() == name)
                    .then(|| value.trim().to_string())
                    .filter(|value| !value.is_empty())
            })
        })
}

fn read_header_value(headers: &HeaderMap, name: &HeaderName) -> Option<String> {
    headers
        .get(name)
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToString::to_string)
}

fn read_groups(headers: &HeaderMap, name: &HeaderName) -> Vec<String> {
    let Some(raw) = read_header_value(headers, name) else {
        return Vec::new();
    };
    raw.split(',')
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToString::to_string)
        .collect()
}
