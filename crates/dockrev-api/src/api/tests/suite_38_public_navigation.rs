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

#[derive(Clone)]
struct PublicNavigationStatusRunner;

#[async_trait::async_trait]
impl CommandRunner for PublicNavigationStatusRunner {
    async fn run(
        &self,
        spec: CommandSpec,
        _timeout: Duration,
    ) -> anyhow::Result<CommandOutput> {
        let args = spec.args;
        let (status, stdout) = if args.ends_with(&["version".to_string()]) {
            (0, "Docker Compose version v2.40.0\n".to_string())
        } else if args.ends_with(&["config".to_string(), "--services".to_string()]) {
            (0, "running\npartial\nstopped\nunknown\n".to_string())
        } else if args.iter().any(|arg| arg == "ps") {
            (
                0,
                serde_json::json!([
                    { "Service": "running", "State": "running" },
                    { "Service": "partial", "State": "running" },
                    { "Service": "partial", "State": "exited" },
                    { "Service": "unknown", "State": "mystery" }
                ])
                .to_string(),
            )
        } else {
            (0, String::new())
        };
        Ok(CommandOutput {
            status,
            stdout,
            stderr: String::new(),
        })
    }
}

#[tokio::test]
async fn public_navigation_filters_archived_missing_and_normalizes_entries() {
    let state = test_state_auth_required(":memory:").await;
    let app = api::router(state.clone());

    let compose_path = format!("/tmp/dockrev-public-nav-filter-{}.yml", ulid::Ulid::new());
    std::fs::write(
        &compose_path,
        r#"
services:
  zebra:
    image: ghcr.io/acme/zebra:1.0
    labels:
      homepage.href: https://zebra.example.com
      homepage.public: "true"
  alpha:
    image: ghcr.io/acme/alpha:1.0
    labels:
      homepage.group: Brain
      homepage.name: Zulu
      homepage.href: https://zulu.example.com
      homepage.description: "   "
      homepage.icon: "   "
      homepage.public: "true"
  beta:
    image: ghcr.io/acme/beta:1.0
    labels:
      homepage.group: Brain
      homepage.name: Alpha
      homepage.href: /alpha
      homepage.description: Alpha desc
      homepage.icon: si-github
      homepage.public: "true"
  archived-service:
    image: ghcr.io/acme/archived:1.0
    labels:
      homepage.group: Brain
      homepage.name: Archived Service
      homepage.href: https://archived-service.example.com
      homepage.public: "true"
"#,
    )
    .unwrap();
    let stack_id = seed_stack_from_compose(&state, "demo", &compose_path).await;
    let now = test_now_rfc3339();
    let archived_service_id = state
        .db
        .list_services_for_check(&stack_id)
        .await
        .unwrap()
        .into_iter()
        .find(|service| service.name == "archived-service")
        .expect("archived service must exist")
        .id;
    state
        .db
        .set_service_archived(&archived_service_id, true, Some("user_archive"), &now)
        .await
        .unwrap();

    let archived_stack_compose = format!(
        "/tmp/dockrev-public-nav-archived-stack-{}.yml",
        ulid::Ulid::new()
    );
    std::fs::write(
        &archived_stack_compose,
        r#"
services:
  hidden-stack-service:
    image: ghcr.io/acme/hidden-stack:1.0
    labels:
      homepage.name: Hidden Stack
      homepage.href: https://hidden-stack.example.com
      homepage.public: "true"
"#,
    )
    .unwrap();
    let archived_stack_id = seed_stack_from_compose(
        &state,
        "archived-stack",
        &archived_stack_compose,
    )
    .await;
    state
        .db
        .set_stack_archived(&archived_stack_id, true, Some("user_archive"), &now)
        .await
        .unwrap();

    let missing_stack_compose = format!(
        "/tmp/dockrev-public-nav-missing-stack-{}.yml",
        ulid::Ulid::new()
    );
    std::fs::write(
        &missing_stack_compose,
        r#"
services:
  missing-stack-service:
    image: ghcr.io/acme/missing-stack:1.0
    labels:
      homepage.name: Missing Stack
      homepage.href: https://missing-stack.example.com
      homepage.public: "true"
"#,
    )
    .unwrap();
    let missing_stack_id = seed_stack_from_compose(
        &state,
        "missing-stack",
        &missing_stack_compose,
    )
    .await;
    state
        .db
        .upsert_discovered_compose_project(crate::db::DiscoveredComposeProjectUpsert {
            project: "missing-stack".to_string(),
            stack_id: Some(missing_stack_id),
            status: "missing".to_string(),
            last_seen_at: None,
            last_scan_at: now,
            last_error: Some("compose_files_missing".to_string()),
            last_config_files: Some(vec![missing_stack_compose]),
            unarchive_if_active: false,
        })
        .await
        .unwrap();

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
    let categories = body["categories"].as_array().unwrap();

    let brain = categories
        .iter()
        .find(|category| category["name"] == "Brain")
        .expect("Brain category must exist");
    let entries = brain["entries"].as_array().unwrap();
    assert_eq!(entries.len(), 2);
    assert_eq!(entries[0]["name"], "Alpha");
    assert_eq!(entries[0]["description"], "Alpha desc");
    assert_eq!(entries[0]["icon"], "si-github");
    assert_eq!(entries[0]["href"], "/alpha");
    assert_eq!(entries[1]["name"], "Zulu");
    assert_eq!(entries[1]["description"], "");
    assert!(entries[1].get("icon").is_none());

    let uncategorized = categories
        .iter()
        .find(|category| category["name"] == "未分类")
        .expect("unclassified category must exist");
    let uncategorized_entries = uncategorized["entries"].as_array().unwrap();
    assert_eq!(uncategorized_entries.len(), 1);
    assert_eq!(uncategorized_entries[0]["name"], "zebra");
    assert_eq!(uncategorized_entries[0]["description"], "");
    assert!(uncategorized_entries[0].get("icon").is_none());

    let serialized = body.to_string();
    assert!(!serialized.contains("Archived Service"));
    assert!(!serialized.contains("Hidden Stack"));
    assert!(!serialized.contains("Missing Stack"));
}

#[tokio::test]
async fn public_navigation_maps_lifecycle_states_without_inventing_failed() {
    let mut state = test_state_auth_required(":memory:").await;
    Arc::get_mut(&mut state).expect("test state has one owner").runner =
        Arc::new(PublicNavigationStatusRunner);
    let app = api::router(state.clone());

    let compose_path = format!("/tmp/dockrev-public-nav-status-{}.yml", ulid::Ulid::new());
    std::fs::write(
        &compose_path,
        r#"
services:
  running:
    image: ghcr.io/acme/running:1.0
    labels:
      homepage.group: Status
      homepage.href: https://running.example.com
      homepage.public: "true"
  partial:
    image: ghcr.io/acme/partial:1.0
    labels:
      homepage.group: Status
      homepage.href: https://partial.example.com
      homepage.public: "true"
  stopped:
    image: ghcr.io/acme/stopped:1.0
    labels:
      homepage.group: Status
      homepage.href: https://stopped.example.com
      homepage.public: "true"
  unknown:
    image: ghcr.io/acme/unknown:1.0
    labels:
      homepage.group: Status
      homepage.href: https://unknown.example.com
      homepage.public: "true"
"#,
    )
    .unwrap();
    seed_stack_from_compose(&state, "status", &compose_path).await;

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
    let entries = body["categories"][0]["entries"].as_array().unwrap();
    let status_for = |name: &str| {
        entries
            .iter()
            .find(|entry| entry["name"] == name)
            .unwrap()["status"]
            .as_str()
            .unwrap()
    };
    assert_eq!(status_for("running"), "running");
    assert_eq!(status_for("partial"), "partial");
    assert_eq!(status_for("stopped"), "stopped");
    assert_eq!(status_for("unknown"), "unknown");
    assert!(!body.to_string().contains("failed"));
}

#[tokio::test]
async fn public_navigation_returns_unknown_when_lifecycle_observation_is_unavailable() {
    let mut state = test_state_auth_required(":memory:").await;
    Arc::get_mut(&mut state).expect("test state has one owner").runner =
        Arc::new(FailAllRunner);
    let app = api::router(state.clone());

    let compose_path = format!("/tmp/dockrev-public-nav-unavailable-{}.yml", ulid::Ulid::new());
    std::fs::write(
        &compose_path,
        r#"
services:
  api:
    image: ghcr.io/acme/api:1.0
    labels:
      homepage.name: Unavailable API
      homepage.href: https://unavailable.example.com
      homepage.public: "true"
"#,
    )
    .unwrap();
    seed_stack_from_compose(&state, "unavailable", &compose_path).await;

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
    assert_eq!(body["categories"][0]["entries"][0]["status"], "unknown");
}

#[tokio::test]
async fn public_navigation_returns_empty_categories_when_nothing_is_public() {
    let state = test_state_auth_required(":memory:").await;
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
    assert_eq!(body["categories"], serde_json::json!([]));
}
