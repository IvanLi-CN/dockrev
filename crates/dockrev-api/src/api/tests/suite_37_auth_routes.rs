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

async fn store_session(state: &Arc<AppState>, token: &str, username: &str) {
    let stamp = crate::auth_session::format_timestamp(crate::auth_session::now()).unwrap();
    state
        .db
        .insert_auth_session(crate::auth_session::AuthSessionRecord {
            token_hash: crate::auth_session::hash_token(token),
            issuer: "https://idp.test".to_string(),
            subject: format!("subject-{username}"),
            username: Some(username.to_string()),
            groups: Vec::new(),
            avatar_url: None,
            created_at: stamp.clone(),
            last_seen_at: stamp,
        })
        .await
        .unwrap();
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
