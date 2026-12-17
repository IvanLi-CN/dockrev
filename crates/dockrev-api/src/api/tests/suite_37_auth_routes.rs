// Auth route lifecycle: which login routes exist, how a callback is refused, and what logout
// revokes. Split from suite_15 to stay inside the file budget.
fn oidc_test_config(issuer: &str) -> crate::config::OidcConfig {
    crate::config::OidcConfig {
        issuer: issuer.to_string(),
        client_id: "dockrev".to_string(),
        client_secret: "secret".to_string(),
        redirect_url: "https://dockrev.test/api/auth/callback".to_string(),
        user_claim: "preferred_username".to_string(),
        groups_claim: "groups".to_string(),
        request_groups_scope: false,
    }
}

async fn oidc_state(db_path: &str, allowed_user: Option<&str>, issuer: &str) -> Arc<AppState> {
    let mut state = test_state_with_authz(db_path, allowed_user, None, false).await;
    let oidc_config = oidc_test_config(issuer);
    let provider = crate::oidc::OidcProvider::new(oidc_config.clone()).expect("oidc provider");
    {
        let shared = Arc::get_mut(&mut state).expect("test state has one owner");
        shared.config.auth_scheme = crate::config::AuthScheme::Oidc;
        shared.config.auth_oidc = Some(oidc_config);
        shared.oidc = Some(Arc::new(provider));
    }
    state
}

fn session_cookie(token: &str) -> String {
    format!("{}={token}", crate::auth_session::SESSION_COOKIE)
}

fn login_state_cookie(state: &str) -> String {
    format!("{}={state}", crate::auth_session::LOGIN_STATE_COOKIE)
}

/// Stores the row the API would have written, aged by the two windows that decide usability.
async fn store_session_at(
    state: &Arc<AppState>,
    token: &str,
    username: &str,
    created_ago_seconds: i64,
    last_seen_ago_seconds: i64,
) {
    let now = crate::auth_session::now();
    let created_at =
        crate::auth_session::format_timestamp(now - time::Duration::seconds(created_ago_seconds))
            .unwrap();
    let last_seen_at =
        crate::auth_session::format_timestamp(now - time::Duration::seconds(last_seen_ago_seconds))
            .unwrap();
    let issuer = state
        .config
        .auth_oidc
        .as_ref()
        .map(|oidc| oidc.issuer.clone())
        .unwrap_or_default();
    state
        .db
        .insert_auth_session(crate::auth_session::AuthSessionRecord {
            token_hash: crate::auth_session::hash_token(token),
            issuer,
            subject: format!("subject-{username}"),
            username: Some(username.to_string()),
            groups: Vec::new(),
            avatar_url: None,
            created_at,
            last_seen_at,
        })
        .await
        .unwrap();
}

async fn store_session(state: &Arc<AppState>, token: &str, username: &str) {
    store_session_at(state, token, username, 0, 0).await;
}

/// Login routes exist only where a login can happen, so a deployment that never logs in must not
/// expose a logout endpoint that quietly accepts requests.
#[tokio::test]
async fn login_routes_exist_only_under_oidc() {
    for scheme in [
        crate::config::AuthScheme::Forward,
        crate::config::AuthScheme::Public,
    ] {
        let mut state = test_state_with_authz(":memory:", Some("alice"), None, false).await;
        {
            let shared = Arc::get_mut(&mut state).expect("test state has one owner");
            shared.config.auth_scheme = scheme;
        }
        let app = api::router(state);

        let login = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/api/auth/login")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(login.status(), 404);

        let callback = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/api/auth/callback?code=x&state=y")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(callback.status(), 404);

        // Unknown POST paths all answer the same way, so matching that control proves the logout
        // route is absent instead of merely refusing this one request. The status alone cannot: the
        // guarded handlers answer 404 themselves when no provider is configured, while an unmatched
        // path answers 405 with no body, so only the body tells the two apart.
        let unknown = app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/auth/unknown")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        let logout = app
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/auth/logout")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert!(logout.headers().get("set-cookie").is_none());
        let logout_status = logout.status();
        let unknown_status = unknown.status();
        let logout_body = axum::body::to_bytes(logout.into_body(), usize::MAX)
            .await
            .unwrap();
        let unknown_body = axum::body::to_bytes(unknown.into_body(), usize::MAX)
            .await
            .unwrap();
        assert_eq!(logout_status, unknown_status);
        assert_eq!(logout_body, unknown_body);
    }
}

#[tokio::test]
async fn oidc_login_route_reports_an_unreachable_identity_provider() {
    // Loopback port 1 refuses immediately, so this stays deterministic without a live IdP.
    let state = oidc_state(":memory:", Some("alice"), "http://127.0.0.1:1").await;
    let app = api::router(state);

    let resp = app
        .oneshot(
            Request::builder()
                .uri("/api/auth/login")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 500);
    let body = response_json(resp).await;
    assert_eq!(
        body["error"]["details"]["reason"],
        "identity_provider_unavailable"
    );
}

#[tokio::test]
async fn oidc_callback_refuses_a_login_this_browser_did_not_start() {
    let state = oidc_state(":memory:", Some("alice"), "https://idp.test").await;
    let app = api::router(state);

    // A captured callback carries a plausible code and state; what it cannot carry is the state
    // cookie of the browser that started the login.
    let no_cookie = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/auth/callback?code=captured&state=captured-state")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(no_cookie.status(), 400);
    let body = response_json(no_cookie).await;
    assert_eq!(
        body["error"]["details"]["reason"],
        "oidc_login_state_mismatch"
    );

    let other_browser = app
        .oneshot(
            Request::builder()
                .uri("/api/auth/callback?code=captured&state=captured-state")
                .header("Cookie", login_state_cookie("another-browsers-state"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(other_browser.status(), 400);
    let body = response_json(other_browser).await;
    assert_eq!(
        body["error"]["details"]["reason"],
        "oidc_login_state_mismatch"
    );
}

#[tokio::test]
async fn oidc_callback_reports_rejections_without_calling_the_identity_provider() {
    let state = oidc_state(":memory:", Some("alice"), "https://idp.test").await;
    let app = api::router(state);

    let rejected = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/auth/callback?error=access_denied")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(rejected.status(), 400);
    let body = response_json(rejected).await;
    assert_eq!(
        body["error"]["details"]["reason"],
        "identity_provider_rejected_login"
    );

    // A state Dockrev never issued cannot be completed, even when the code looks plausible.
    let unknown_state = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/auth/callback?code=plausible&state=never-issued")
                .header("Cookie", login_state_cookie("never-issued"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(unknown_state.status(), 400);
    let body = response_json(unknown_state).await;
    assert_eq!(body["error"]["details"]["reason"], "oidc_login_failed");

    let missing_code = app
        .oneshot(
            Request::builder()
                .uri("/api/auth/callback?state=anything")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(missing_code.status(), 400);
}

#[tokio::test]
async fn oidc_logout_revokes_the_session_it_was_called_with() {
    let state = oidc_state(":memory:", Some("alice"), "https://idp.test").await;
    let token = "logout-session-token";
    store_session(&state, token, "alice").await;
    let app = api::router(state);
    let cookie = format!("{}={token}", crate::auth_session::SESSION_COOKIE);

    let before = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/settings")
                .header("Cookie", &cookie)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(before.status(), 200);

    let logout = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/auth/logout")
                .header("Cookie", &cookie)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(logout.status(), 303);
    assert_eq!(logout.headers().get("location").unwrap(), "/");
    let cleared = logout
        .headers()
        .get("set-cookie")
        .unwrap()
        .to_str()
        .unwrap();
    assert!(cleared.contains("Max-Age=0"));

    let after = app
        .oneshot(
            Request::builder()
                .uri("/api/settings")
                .header("Cookie", &cookie)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(after.status(), 401);
    let body = response_json(after).await;
    assert_eq!(body["error"]["details"]["reason"], "identity_missing");
}

/// A session goes stale after the idle window even while its absolute lifetime has days left.
#[tokio::test]
async fn an_idle_session_is_rejected_before_its_absolute_lifetime_ends() {
    let state = oidc_state(":memory:", Some("alice"), "https://idp.test").await;
    let token = "idle-session-token";
    // Created two hours ago, so the seven-day lifetime is untouched; last seen thirteen hours ago.
    store_session_at(&state, token, "alice", 2 * 3600, 13 * 3600).await;
    let app = api::router(state);

    let resp = app
        .oneshot(
            Request::builder()
                .uri("/api/settings")
                .header("Cookie", session_cookie(token))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 401);
    let body = response_json(resp).await;
    assert_eq!(body["error"]["details"]["reason"], "identity_missing");
}

/// The absolute lifetime applies even to a session that stayed busy the whole time.
#[tokio::test]
async fn a_session_past_its_absolute_lifetime_is_rejected_while_still_fresh() {
    let state = oidc_state(":memory:", Some("alice"), "https://idp.test").await;
    let token = "aged-session-token";
    store_session_at(&state, token, "alice", 8 * 24 * 3600, 0).await;
    let app = api::router(state);

    let resp = app
        .oneshot(
            Request::builder()
                .uri("/api/settings")
                .header("Cookie", session_cookie(token))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 401);
}

/// Pointing the deployment at another identity provider must retire the sessions it did not mint.
#[tokio::test]
async fn a_session_from_another_issuer_is_rejected_and_forgotten() {
    let state = oidc_state(":memory:", Some("alice"), "https://idp.test").await;
    let token = "foreign-issuer-token";
    let stamp = crate::auth_session::format_timestamp(crate::auth_session::now()).unwrap();
    state
        .db
        .insert_auth_session(crate::auth_session::AuthSessionRecord {
            token_hash: crate::auth_session::hash_token(token),
            issuer: "https://previous-idp.test".to_string(),
            subject: "subject-alice".to_string(),
            username: Some("alice".to_string()),
            groups: Vec::new(),
            avatar_url: None,
            created_at: stamp.clone(),
            last_seen_at: stamp,
        })
        .await
        .unwrap();
    let app = api::router(state.clone());

    let resp = app
        .oneshot(
            Request::builder()
                .uri("/api/settings")
                .header("Cookie", session_cookie(token))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 401);

    // The row is dropped instead of being re-checked on every request.
    assert!(
        state
            .db
            .load_auth_session(&crate::auth_session::hash_token(token))
            .await
            .unwrap()
            .is_none()
    );
}

/// An authorized request moves the idle deadline forward.
#[tokio::test]
async fn an_authorized_request_moves_last_seen_forward() {
    let state = oidc_state(":memory:", Some("alice"), "https://idp.test").await;
    let token = "touched-session-token";
    // One hour into the lifetime, last seen six minutes ago: past the touch interval but usable.
    store_session_at(&state, token, "alice", 3600, 6 * 60).await;
    let hash = crate::auth_session::hash_token(token);
    let before = state
        .db
        .load_auth_session(&hash)
        .await
        .unwrap()
        .unwrap()
        .last_seen_at;
    let app = api::router(state.clone());

    let resp = app
        .oneshot(
            Request::builder()
                .uri("/api/settings")
                .header("Cookie", session_cookie(token))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);

    let after = state
        .db
        .load_auth_session(&hash)
        .await
        .unwrap()
        .unwrap()
        .last_seen_at;
    assert_ne!(after, before);
}

#[tokio::test]
async fn oidc_session_outside_the_allowlist_is_forbidden() {
    let state = oidc_state(":memory:", Some("alice"), "https://idp.test").await;
    let token = "non-administrator-token";
    store_session(&state, token, "bob").await;
    let app = api::router(state);

    let resp = app
        .oneshot(
            Request::builder()
                .uri("/api/settings")
                .header("Cookie", session_cookie(token))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 403);
    let body = response_json(resp).await;
    assert_eq!(body["error"]["code"], "forbidden");
    assert_eq!(
        body["error"]["details"]["reason"],
        "authz_not_administrator"
    );
    assert_eq!(body["error"]["details"]["currentUser"], "bob");
    // The blocked console offers a way out of this conclusion, so the details must name it.
    assert_eq!(
        body["error"]["details"]["logoutUrl"],
        "/api/auth/logout"
    );
}

#[tokio::test]
async fn public_mode_answers_a_protected_route_without_identity() {
    let mut state = test_state_with_authz(":memory:", Some("alice"), None, false).await;
    {
        let shared = Arc::get_mut(&mut state).expect("test state has one owner");
        shared.config.auth_scheme = crate::config::AuthScheme::Public;
    }
    let app = api::router(state);

    let resp = app
        .oneshot(
            Request::builder()
                .uri("/api/settings")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let body = response_json(resp).await;
    assert_eq!(body["auth"]["scheme"], "public");
    assert_eq!(body["auth"]["authorizationMode"], "public_mode");
}

#[tokio::test]
async fn a_logout_that_cannot_revoke_the_row_still_clears_the_cookie() {
    // The browser must not keep a token the operator believes is gone, even when the delete failed;
    // the status still reports the failure because the row may survive.
    let failed = api::auth_routes::logout_response(Err(anyhow::anyhow!("database is locked")));
    assert_eq!(failed.status(), 500);
    let cleared = failed
        .headers()
        .get("set-cookie")
        .and_then(|value| value.to_str().ok())
        .map(str::to_string)
        .unwrap_or_default();
    assert!(cleared.starts_with(crate::auth_session::SESSION_COOKIE));
    assert!(cleared.contains("Max-Age=0"));

    let revoked = api::auth_routes::logout_response(Ok(()));
    assert_eq!(revoked.status(), 303);
    assert!(revoked.headers().get("set-cookie").is_some());
}
