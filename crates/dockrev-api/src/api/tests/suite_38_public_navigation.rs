#[tokio::test]
async fn public_navigation_is_anonymous_and_returns_only_explicit_public_entries() {
    let state = test_state_auth_required(":memory:").await;
    let app = api::router(state.clone());

    let compose_path = format!("/tmp/dockrev-public-nav-{}.yml", ulid::Ulid::new());
    std::fs::write(
        &compose_path,
        r#"
services:
  api:
    image: ghcr.io/acme/api:5.2.1
    labels:
      homepage.group: Brain
      homepage.name: Acme API
      homepage.icon: si-github
      homepage.href: https://api.example.com
      homepage.description: Primary API
      homepage.public: "true"
  hidden:
    image: ghcr.io/acme/hidden:1.0
    labels:
      homepage.group: Brain
      homepage.name: Hidden
      homepage.href: https://hidden.example.com
      homepage.public: "false"
  unlabeled:
    image: ghcr.io/acme/unlabeled:1.0
    labels:
      homepage.name: Unlabeled
      homepage.href: https://unlabeled.example.com
  invalid-href:
    image: ghcr.io/acme/invalid:1.0
    labels:
      homepage.name: Invalid
      homepage.href: "javascript:alert(1)"
      homepage.public: "true"
  no-href:
    image: ghcr.io/acme/no-href:1.0
    labels:
      homepage.name: No Href
      homepage.public: "true"
"#,
    )
    .unwrap();
    seed_stack_from_compose(&state, "demo", &compose_path).await;

    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/public/navigation")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), 200);
    let body = response_json(response).await;
    assert_eq!(body["viewer"]["conclusion"], "unauthorized");
    assert!(body["viewer"].get("displayName").is_none());
    assert!(body["viewer"].get("loginUrl").is_none());

    let categories = body["categories"].as_array().unwrap();
    assert_eq!(categories.len(), 1);
    assert_eq!(categories[0]["name"], "Brain");
    let entries = categories[0]["entries"].as_array().unwrap();
    assert_eq!(entries.len(), 1);
    let entry = &entries[0];
    assert_eq!(entry["name"], "Acme API");
    assert_eq!(entry["description"], "Primary API");
    assert_eq!(entry["icon"], "si-github");
    assert_eq!(entry["href"], "https://api.example.com/");
    assert_eq!(entry["status"], "stopped");
    let keys = entry
        .as_object()
        .unwrap()
        .keys()
        .cloned()
        .collect::<std::collections::BTreeSet<_>>();
    assert_eq!(
        keys,
        ["description", "href", "icon", "name", "status"]
            .into_iter()
            .map(ToString::to_string)
            .collect()
    );
    assert!(body.get("items").is_none());

    let protected = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/homepage/nav")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(protected.status(), 401);

    let icon = app
        .oneshot(
            Request::builder()
                .uri("/api/homepage-icons/unknown/foo.svg")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(icon.status(), 404);
}

#[tokio::test]
async fn public_navigation_reports_forbidden_and_administrator_viewers_without_leaking_config() {
    let state = test_state_with_authz(":memory:", Some("alice"), None, false).await;
    let app = api::router(state.clone());

    let forbidden = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/public/navigation")
                .header("X-Forwarded-User", "bob")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(forbidden.status(), 200);
    let forbidden = response_json(forbidden).await;
    assert_eq!(forbidden["viewer"]["conclusion"], "forbidden");
    assert_eq!(forbidden["viewer"]["displayName"], "bob");
    assert!(forbidden["viewer"].get("allowedUserMasked").is_none());
    assert!(forbidden["viewer"].get("allowedGroupMasked").is_none());

    let administrator = app
        .oneshot(
            Request::builder()
                .uri("/api/public/navigation")
                .header("X-Forwarded-User", "alice")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(administrator.status(), 200);
    let administrator = response_json(administrator).await;
    assert_eq!(administrator["viewer"]["conclusion"], "administrator");
    assert_eq!(administrator["viewer"]["displayName"], "alice");
    assert!(administrator["viewer"].get("loginUrl").is_none());
}

#[tokio::test]
async fn public_navigation_reports_public_mode_viewer() {
    let mut state = test_state_with_authz(":memory:", Some("alice"), None, false).await;
    {
        let shared = std::sync::Arc::get_mut(&mut state).expect("test state has one owner");
        shared.config.auth_scheme = crate::config::AuthScheme::Public;
    }
    let app = api::router(state);

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/public/navigation")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), 200);
    let body = response_json(response).await;
    assert_eq!(body["viewer"]["conclusion"], "public_mode");
    assert!(body["viewer"].get("displayName").is_none());
    assert!(body["viewer"].get("loginUrl").is_none());
    assert!(body["viewer"].get("logoutUrl").is_none());
}
