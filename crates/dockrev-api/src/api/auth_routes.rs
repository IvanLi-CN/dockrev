//! Login, callback and logout endpoints. Mounted only for `DOCKREV_AUTH_MODE=oidc`.

use std::sync::Arc;

use axum::extract::{Query, State};
use axum::http::{HeaderMap, header};
use axum::response::{IntoResponse, Redirect, Response};
use serde::Deserialize;
use serde_json::json;

use crate::auth_session;
use crate::error::ApiError;
use crate::state::AppState;

pub const CALLBACK_PATH: &str = "/api/auth/callback";

#[derive(Deserialize)]
pub struct LoginQuery {
    /// `switch=1` asks the provider for fresh credentials. The console can only end its own
    /// session, so changing account has to start with the provider signing someone else in.
    #[serde(default)]
    switch: Option<String>,
}

pub async fn login(
    State(state): State<Arc<AppState>>,
    Query(query): Query<LoginQuery>,
) -> Result<Response, ApiError> {
    let oidc = provider(&state)?;
    let force_reauthentication = query
        .switch
        .as_deref()
        .map(str::trim)
        .is_some_and(|value| value == "1" || value.eq_ignore_ascii_case("true"));
    let (url, login_state) = oidc
        .begin_login(force_reauthentication)
        .await
        .map_err(|error| identity_provider_unavailable(&state, error))?;
    let mut response = Redirect::to(&url).into_response();
    response.headers_mut().insert(
        header::SET_COOKIE,
        auth_session::set_login_state_cookie(&login_state),
    );
    Ok(response)
}

#[derive(Deserialize)]
pub struct CallbackQuery {
    code: Option<String>,
    state: Option<String>,
    error: Option<String>,
}

pub async fn callback(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<CallbackQuery>,
) -> Result<Response, ApiError> {
    let oidc = provider(&state)?;
    if let Some(error) = query.error {
        return Err(ApiError::invalid_argument(format!(
            "identity provider rejected the login: {error}"
        ))
        .with_details(json!({ "reason": "identity_provider_rejected_login" })));
    }
    let code = query
        .code
        .filter(|value| !value.is_empty())
        .ok_or_else(|| ApiError::invalid_argument("authorization code is missing"))?;
    let login_state = query
        .state
        .filter(|value| !value.is_empty())
        .ok_or_else(|| ApiError::invalid_argument("login state is missing"))?;

    // The state must also come back to the browser that started the login: otherwise a captured
    // callback would install someone else's identity in this browser.
    if auth_session::login_state(&headers).as_deref() != Some(login_state.as_str()) {
        return Err(ApiError::invalid_argument(
            "the login did not start in this browser; start again",
        )
        .with_details(json!({ "reason": "oidc_login_state_mismatch" })));
    }

    let identity = oidc
        .complete_login(&code, &login_state)
        .await
        .map_err(|error| {
            tracing::warn!(error = %error, "oidc login failed");
            ApiError::invalid_argument("the login could not be verified; start again")
                .with_details(json!({ "reason": "oidc_login_failed" }))
        })?;

    // The session proves who the visitor is; it deliberately does not assert that they may use
    // Dockrev. The allowlist is applied per request, so granting access later needs no new login.
    let token = auth_session::issue(&state, &identity).await?;
    let mut response = Redirect::to("/").into_response();
    response
        .headers_mut()
        .append(header::SET_COOKIE, auth_session::set_cookie_value(&token));
    response
        .headers_mut()
        .append(header::SET_COOKIE, auth_session::clear_login_state_cookie());
    Ok(response)
}

pub async fn logout(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    provider(&state)?;
    let revocation = match auth_session::cookie_token(&headers) {
        Some(token) => {
            state
                .db
                .delete_auth_session(&dockrev_common::auth_session::hash_token(&token))
                .await
        }
        None => Ok(()),
    };
    let response = logout_response(revocation);
    Ok(response)
}

/// Answers a logout by clearing the browser's cookie whatever the revocation returned.
///
/// The browser must never keep presenting a token the operator believes is gone, so the failure is
/// reported in the status (the row may still exist) while the cookie is cleared regardless.
pub(crate) fn logout_response(revocation: anyhow::Result<()>) -> Response {
    let mut response = match revocation {
        Ok(()) => Redirect::to("/").into_response(),
        Err(error) => {
            tracing::error!(error = %error, "logout could not revoke the session");
            ApiError::internal("logout could not revoke the session").into_response()
        }
    };
    response
        .headers_mut()
        .insert(header::SET_COOKIE, auth_session::clear_cookie_value());
    response
}

fn provider(state: &AppState) -> Result<&Arc<crate::oidc::OidcProvider>, ApiError> {
    state
        .oidc
        .as_ref()
        .ok_or_else(|| ApiError::not_found("OIDC login is not enabled"))
}

fn identity_provider_unavailable(state: &AppState, error: anyhow::Error) -> ApiError {
    tracing::error!(
        issuer = state
            .oidc
            .as_ref()
            .map(|oidc| oidc.issuer())
            .unwrap_or_default(),
        error = %error,
        "identity provider is unreachable"
    );
    ApiError::internal("identity provider is unreachable")
        .with_details(json!({ "reason": "identity_provider_unavailable" }))
}
