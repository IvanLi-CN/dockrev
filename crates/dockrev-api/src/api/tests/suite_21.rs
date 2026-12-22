#[tokio::test]
async fn resource_usage_history_returns_samples_for_window() {
    let state = test_state(":memory:").await;
    let app = api::router(state.clone());

    let compose_path = format!("/tmp/dockrev-resource-history-{}.yml", ulid::Ulid::new());
    std::fs::write(
        &compose_path,
        r#"
services:
  web:
    image: nginx:1.27
"#,
    )
    .unwrap();
    let stack_id = seed_stack_from_compose(&state, "demo", &compose_path).await;
    let services = state.db.list_services_for_check(&stack_id).await.unwrap();
    let service_id = services
        .iter()
        .find(|service| service.name == "web")
        .unwrap()
        .id
        .clone();

    let now = time::OffsetDateTime::now_utc();
    let sampled_at_1 = (now - time::Duration::minutes(20))
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap();
    let sampled_at_2 = (now - time::Duration::minutes(5))
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap();

    state
        .metrics
        .insert_samples(&[
            crate::db::ServiceResourceSampleInput {
                service_id: service_id.clone(),
                sampled_at: sampled_at_1,
                cpu_percent: 12.5,
                mem_used_bytes: Some(128 * 1024 * 1024),
                mem_limit_bytes: Some(1024 * 1024 * 1024),
                net_rx_bytes: Some(5_000_000),
                net_tx_bytes: Some(2_500_000),
                block_read_bytes: Some(1_300_000),
                block_write_bytes: Some(900_000),
                pids: Some(8),
                container_count: 1,
            },
            crate::db::ServiceResourceSampleInput {
                service_id: service_id.clone(),
                sampled_at: sampled_at_2,
                cpu_percent: 18.0,
                mem_used_bytes: Some(156 * 1024 * 1024),
                mem_limit_bytes: Some(1024 * 1024 * 1024),
                net_rx_bytes: Some(8_000_000),
                net_tx_bytes: Some(4_800_000),
                block_read_bytes: Some(2_300_000),
                block_write_bytes: Some(1_700_000),
                pids: Some(11),
                container_count: 1,
            },
        ])
        .await
        .unwrap();
    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri(format!(
                    "/api/services/{service_id}/resource-usage/history?window=1h"
                ))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let payload = response_json(resp).await;
    assert_eq!(payload["serviceId"].as_str(), Some(service_id.as_str()));
    assert_eq!(payload["window"].as_str(), Some("1h"));
    let samples = payload["samples"].as_array().unwrap();
    assert_eq!(samples.len(), 2);
    assert_eq!(samples[0]["containerCount"].as_u64(), Some(1));
    assert_eq!(samples[1]["cpuPercent"].as_f64(), Some(18.0));
    assert!(payload.get("resolutionSeconds").is_none());
    assert!(payload.get("peaks").is_none());

    let resp = app.clone()
        .oneshot(
            Request::builder()
                .uri(format!(
                    "/api/services/{service_id}/resource-usage/history?window=7d"
                ))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let payload = response_json(resp).await;
    assert_eq!(payload["window"].as_str(), Some("7d"));
    assert_eq!(payload["resolutionSeconds"].as_u64(), Some(60));
    assert_eq!(payload["samples"].as_array().unwrap().len(), 2);
    assert_eq!(payload["peaks"].as_array().unwrap().len(), 2);

    let resp = app.clone().oneshot(
            Request::builder()
                .uri(format!(
                    "/api/services/{service_id}/resource-usage/history?window=30d"
                ))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let payload = response_json(resp).await;
    assert_eq!(payload["window"].as_str(), Some("30d"));
    assert_eq!(payload["resolutionSeconds"].as_u64(), Some(300));
    let samples = payload["samples"].as_array().unwrap();
    let peaks = payload["peaks"].as_array().unwrap();
    assert_eq!(samples.len(), 2);
    assert_eq!(peaks.len(), 2);
    assert_eq!(samples[0]["cpuPercent"].as_f64(), Some(12.5));
    assert_eq!(samples[1]["cpuPercent"].as_f64(), Some(18.0));
    assert_eq!(samples[1]["netRxBytes"].as_u64(), Some(8_000_000));
    assert_eq!(peaks[0]["cpuPercent"].as_f64(), Some(12.5));
    assert_eq!(peaks[1]["cpuPercent"].as_f64(), Some(18.0));
}

#[tokio::test]
async fn resource_usage_overview_returns_latest_samples_and_rates() {
    let state = test_state(":memory:").await;
    let app = api::router(state.clone());

    let compose_path = format!("/tmp/dockrev-resource-overview-{}.yml", ulid::Ulid::new());
    std::fs::write(
        &compose_path,
        r#"
services:
  web:
    image: nginx:1.27
  worker:
    image: busybox:1.36
"#,
    )
    .unwrap();
    let stack_id = seed_stack_from_compose(&state, "demo", &compose_path).await;
    let services = state.db.list_services_for_check(&stack_id).await.unwrap();
    let web_id = services
        .iter()
        .find(|svc| svc.name == "web")
        .unwrap()
        .id
        .clone();
    let worker_id = services
        .iter()
        .find(|svc| svc.name == "worker")
        .unwrap()
        .id
        .clone();

    let now = time::OffsetDateTime::now_utc();
    let sampled_at_1 = (now - time::Duration::minutes(10))
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap();
    let sampled_at_2 = (now - time::Duration::minutes(5))
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap();
    let worker_sampled_at = (now - time::Duration::hours(2))
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap();

    state
        .metrics
        .insert_samples(&[
            crate::db::ServiceResourceSampleInput {
                service_id: web_id.clone(),
                sampled_at: sampled_at_1,
                cpu_percent: 10.0,
                mem_used_bytes: Some(128 * 1024 * 1024),
                mem_limit_bytes: Some(1024 * 1024 * 1024),
                net_rx_bytes: Some(1_000_000),
                net_tx_bytes: Some(2_000_000),
                block_read_bytes: None,
                block_write_bytes: None,
                pids: Some(5),
                container_count: 1,
            },
            crate::db::ServiceResourceSampleInput {
                service_id: web_id.clone(),
                sampled_at: sampled_at_2,
                cpu_percent: 15.5,
                mem_used_bytes: Some(160 * 1024 * 1024),
                mem_limit_bytes: Some(1024 * 1024 * 1024),
                net_rx_bytes: Some(1_300_000),
                net_tx_bytes: Some(2_600_000),
                block_read_bytes: None,
                block_write_bytes: None,
                pids: Some(6),
                container_count: 1,
            },
            crate::db::ServiceResourceSampleInput {
                service_id: worker_id.clone(),
                sampled_at: worker_sampled_at.clone(),
                cpu_percent: 3.25,
                mem_used_bytes: Some(64 * 1024 * 1024),
                mem_limit_bytes: Some(512 * 1024 * 1024),
                net_rx_bytes: Some(5_000),
                net_tx_bytes: Some(7_000),
                block_read_bytes: None,
                block_write_bytes: None,
                pids: Some(2),
                container_count: 1,
            },
            crate::db::ServiceResourceSampleInput {
                service_id: "orphan-service".to_string(),
                sampled_at: worker_sampled_at.clone(),
                cpu_percent: 99.0,
                mem_used_bytes: Some(64 * 1024 * 1024),
                mem_limit_bytes: Some(512 * 1024 * 1024),
                net_rx_bytes: Some(9_000),
                net_tx_bytes: Some(10_000),
                block_read_bytes: None,
                block_write_bytes: None,
                pids: Some(2),
                container_count: 1,
            },
        ])
        .await
        .unwrap();
    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/services/resource-usage/overview?window=1h")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let payload = response_json(resp).await;
    assert_eq!(payload["enabled"].as_bool(), Some(true));
    assert_eq!(payload["window"].as_str(), Some("1h"));
    assert_eq!(payload["staleAfterSeconds"].as_u64(), Some(60));
    let rows = payload["services"].as_array().unwrap();
    assert_eq!(rows.len(), 2);

    let web = rows
        .iter()
        .find(|row| row["serviceId"].as_str() == Some(web_id.as_str()))
        .unwrap();
    assert_eq!(web["sampleCount"].as_u64(), Some(2));
    assert_eq!(web["cpuPercent"].as_f64(), Some(15.5));
    assert_eq!(web["memUsedBytes"].as_u64(), Some(160 * 1024 * 1024));
    assert_eq!(web["stale"].as_bool(), Some(true));
    assert_eq!(web["netRxRateBps"].as_f64(), Some(1000.0));
    assert_eq!(web["netTxRateBps"].as_f64(), Some(2000.0));

    let worker = rows
        .iter()
        .find(|row| row["serviceId"].as_str() == Some(worker_id.as_str()))
        .unwrap();
    assert_eq!(worker["sampleCount"].as_u64(), Some(0));
    assert_eq!(worker["sampledAt"].as_str(), Some(worker_sampled_at.as_str()));
    assert_eq!(worker["cpuPercent"].as_f64(), Some(3.25));
    assert_eq!(worker["memUsedBytes"].as_u64(), Some(64 * 1024 * 1024));
    assert!(worker["netRxRateBps"].is_null());
    assert!(worker["netTxRateBps"].is_null());
    assert_eq!(worker["stale"].as_bool(), Some(true));

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/services/resource-usage/overview?window=3m")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let payload = response_json(resp).await;
    let rows = payload["services"].as_array().unwrap();
    let web = rows
        .iter()
        .find(|row| row["serviceId"].as_str() == Some(web_id.as_str()))
        .unwrap();
    assert_eq!(web["sampleCount"].as_u64(), Some(0));
    let worker = rows
        .iter()
        .find(|row| row["serviceId"].as_str() == Some(worker_id.as_str()))
        .unwrap();
    assert_eq!(worker["sampleCount"].as_u64(), Some(0));

    for window in ["7d", "30d"] {
        let resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri(format!("/api/services/resource-usage/overview?window={window}"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), 200);
        let payload = response_json(resp).await;
        assert_eq!(payload["window"].as_str(), Some(window));
        let rows = payload["services"].as_array().unwrap();
        assert_eq!(rows.len(), 2);
        assert!(rows
            .iter()
            .all(|row| row["serviceId"].as_str() != Some("orphan-service")));
        let web = rows
            .iter()
            .find(|row| row["serviceId"].as_str() == Some(web_id.as_str()))
            .unwrap();
        assert_eq!(web["sampleCount"].as_u64(), Some(2));
        let worker = rows
            .iter()
            .find(|row| row["serviceId"].as_str() == Some(worker_id.as_str()))
            .unwrap();
        assert_eq!(worker["sampleCount"].as_u64(), Some(1));
    }
}

#[tokio::test]
async fn resource_usage_overview_backfills_latest_samples_during_upgrade() {
    let db_path = format!(
        "/tmp/dockrev-resource-latest-backfill-{}.sqlite",
        ulid::Ulid::new()
    );
    let compose_path = format!("/tmp/dockrev-resource-upgrade-{}.yml", ulid::Ulid::new());
    std::fs::write(
        &compose_path,
        r#"
services:
  web:
    image: nginx:1.27
    labels:
      - homepage.group=Brain
      - homepage.name=Web
      - homepage.href=https://web.example.com
"#,
    )
    .unwrap();
    let web_id = {
        let state = test_state(&db_path).await;
        let stack_id = seed_stack_from_compose(&state, "demo", &compose_path).await;
        let services = state.db.list_services_for_check(&stack_id).await.unwrap();
        let web_id = services[0].id.clone();

        state
            .db
            .insert_legacy_metric_fixture(&[
                crate::db::ServiceResourceSampleInput {
                    service_id: web_id.clone(),
                    sampled_at: test_offset_from_now_rfc3339(time::Duration::seconds(-30)),
                    cpu_percent: 8.0,
                    mem_used_bytes: Some(80),
                    mem_limit_bytes: Some(200),
                    net_rx_bytes: Some(1_000),
                    net_tx_bytes: Some(2_000),
                    block_read_bytes: None,
                    block_write_bytes: None,
                    pids: Some(2),
                    container_count: 1,
                },
                crate::db::ServiceResourceSampleInput {
                    service_id: web_id.clone(),
                    sampled_at: test_offset_from_now_rfc3339(time::Duration::seconds(-10)),
                    cpu_percent: 12.0,
                    mem_used_bytes: Some(120),
                    mem_limit_bytes: Some(200),
                    net_rx_bytes: Some(3_000),
                    net_tx_bytes: Some(5_000),
                    block_read_bytes: None,
                    block_write_bytes: None,
                    pids: Some(3),
                    container_count: 1,
                },
            ])
            .await
            .unwrap();

        web_id
    };

    {
        let conn = rusqlite::Connection::open(&db_path).unwrap();
        conn.execute("DELETE FROM service_resource_latest_samples", [])
            .unwrap();
    }

    let state = test_state(&db_path).await;
    let app = api::router(state.clone());

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/services/resource-usage/overview?window=1h")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let payload = response_json(resp).await;
    let rows = payload["services"].as_array().unwrap();
    assert_eq!(rows.len(), 1);
    let web = &rows[0];
    assert_eq!(web["serviceId"].as_str(), Some(web_id.as_str()));
    assert_eq!(web["sampleCount"].as_u64(), Some(2));
    assert_eq!(web["cpuPercent"].as_f64(), Some(12.0));
    assert_eq!(web["memUsedBytes"].as_u64(), Some(120));
    let net_rx = web["netRxRateBps"].as_f64().unwrap();
    assert!((net_rx - 100.0).abs() < 0.01, "unexpected net rx rate: {net_rx}");
    let net_tx = web["netTxRateBps"].as_f64().unwrap();
    assert!((net_tx - 150.0).abs() < 0.01, "unexpected net tx rate: {net_tx}");

    let resp = app
        .oneshot(
            Request::builder()
                .uri("/api/homepage/nav")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let payload = response_json(resp).await;
    let items = payload["items"].as_array().unwrap();
    assert_eq!(items.len(), 1);
    assert_eq!(items[0]["serviceId"].as_str(), Some(web_id.as_str()));
    assert_eq!(items[0]["resource"]["sampleCount"].as_u64(), Some(2));
    assert_eq!(items[0]["resource"]["cpuPercent"].as_f64(), Some(12.0));
}

#[tokio::test]
async fn resource_usage_overview_ignores_out_of_order_older_latest_write() {
    let state = test_state(":memory:").await;
    let app = api::router(state.clone());

    let compose_path = format!("/tmp/dockrev-resource-out-of-order-{}.yml", ulid::Ulid::new());
    std::fs::write(
        &compose_path,
        r#"
services:
  web:
    image: nginx:1.27
"#,
    )
    .unwrap();
    let stack_id = seed_stack_from_compose(&state, "demo", &compose_path).await;
    let services = state.db.list_services_for_check(&stack_id).await.unwrap();
    let web_id = services[0].id.clone();

    state
        .metrics
        .insert_samples(&[
            crate::db::ServiceResourceSampleInput {
                service_id: web_id.clone(),
                sampled_at: test_offset_from_now_rfc3339(time::Duration::seconds(-20)),
                cpu_percent: 10.0,
                mem_used_bytes: Some(100),
                mem_limit_bytes: Some(200),
                net_rx_bytes: Some(1_000),
                net_tx_bytes: Some(2_000),
                block_read_bytes: None,
                block_write_bytes: None,
                pids: Some(2),
                container_count: 1,
            },
            crate::db::ServiceResourceSampleInput {
                service_id: web_id.clone(),
                sampled_at: test_offset_from_now_rfc3339(time::Duration::seconds(-10)),
                cpu_percent: 12.5,
                mem_used_bytes: Some(120),
                mem_limit_bytes: Some(200),
                net_rx_bytes: Some(2_000),
                net_tx_bytes: Some(4_000),
                block_read_bytes: None,
                block_write_bytes: None,
                pids: Some(3),
                container_count: 1,
            },
            crate::db::ServiceResourceSampleInput {
                service_id: web_id.clone(),
                sampled_at: test_offset_from_now_rfc3339(time::Duration::seconds(-30)),
                cpu_percent: 6.0,
                mem_used_bytes: Some(60),
                mem_limit_bytes: Some(200),
                net_rx_bytes: Some(500),
                net_tx_bytes: Some(800),
                block_read_bytes: None,
                block_write_bytes: None,
                pids: Some(1),
                container_count: 1,
            },
        ])
        .await
        .unwrap();

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/services/resource-usage/overview?window=1h")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let payload = response_json(resp).await;
    let web = &payload["services"].as_array().unwrap()[0];
    assert_eq!(web["serviceId"].as_str(), Some(web_id.as_str()));
    assert_eq!(web["cpuPercent"].as_f64(), Some(12.5));
    assert_eq!(web["sampleCount"].as_u64(), Some(3));
    let net_rx = web["netRxRateBps"].as_f64().unwrap();
    assert!((net_rx - 100.0).abs() < 0.01, "unexpected net rx rate: {net_rx}");
}

#[tokio::test]
async fn resource_usage_overview_ignores_previous_sample_outside_requested_window() {
    let state = test_state(":memory:").await;
    let app = api::router(state.clone());

    let compose_path = format!(
        "/tmp/dockrev-resource-window-boundary-{}.yml",
        ulid::Ulid::new()
    );
    std::fs::write(
        &compose_path,
        r#"
services:
  web:
    image: nginx:1.27
"#,
    )
    .unwrap();
    let stack_id = seed_stack_from_compose(&state, "demo", &compose_path).await;
    let services = state.db.list_services_for_check(&stack_id).await.unwrap();
    let web_id = services[0].id.clone();

    state
        .metrics
        .insert_samples(&[
            crate::db::ServiceResourceSampleInput {
                service_id: web_id.clone(),
                sampled_at: test_offset_from_now_rfc3339(time::Duration::minutes(-25)),
                cpu_percent: 8.0,
                mem_used_bytes: Some(80),
                mem_limit_bytes: Some(200),
                net_rx_bytes: Some(500),
                net_tx_bytes: Some(1_000),
                block_read_bytes: None,
                block_write_bytes: None,
                pids: Some(2),
                container_count: 1,
            },
            crate::db::ServiceResourceSampleInput {
                service_id: web_id.clone(),
                sampled_at: test_offset_from_now_rfc3339(time::Duration::minutes(-2)),
                cpu_percent: 12.0,
                mem_used_bytes: Some(120),
                mem_limit_bytes: Some(200),
                net_rx_bytes: Some(2_000),
                net_tx_bytes: Some(4_000),
                block_read_bytes: None,
                block_write_bytes: None,
                pids: Some(3),
                container_count: 1,
            },
        ])
        .await
        .unwrap();

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/services/resource-usage/overview?window=3m")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let payload = response_json(resp).await;
    let web = &payload["services"].as_array().unwrap()[0];
    assert_eq!(web["serviceId"].as_str(), Some(web_id.as_str()));
    assert_eq!(web["sampleCount"].as_u64(), Some(1));
    assert!(web["netRxRateBps"].is_null());
    assert!(web["netTxRateBps"].is_null());
}

#[tokio::test]
async fn resource_usage_overview_degrades_when_monitor_disabled() {
    let state = test_state(":memory:").await;
    let app = api::router(state.clone());

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/settings")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    let settings = response_json(resp).await;
    let put = serde_json::json!({
        "backup": {
            "enabled": settings["backup"]["enabled"],
            "requireSuccess": settings["backup"]["requireSuccess"],
            "skipTargetsOverBytes": settings["backup"]["skipTargetsOverBytes"],
        },
        "resourceMonitor": {
            "enabled": false,
            "sampleIntervalSeconds": 60
        }
    });
    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .method("PUT")
                .uri("/api/settings")
                .header("content-type", "application/json")
                .body(Body::from(put.to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/services/resource-usage/overview?window=1h")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let payload = response_json(resp).await;
    assert_eq!(payload["enabled"].as_bool(), Some(false));
    assert_eq!(payload["window"].as_str(), Some("1h"));
    assert_eq!(payload["staleAfterSeconds"].as_u64(), Some(120));
    assert_eq!(payload["services"].as_array().unwrap().len(), 0);
}

#[tokio::test]
async fn api_jobs_compact_omits_raw_summary_and_keeps_derived_fields() {
    let state = test_state(":memory:").await;
    let app = api::router(state.clone());
    let now = test_now_rfc3339();
    let job_id = ids::new_job_id();
    let job = crate::api::types::JobRecord::new_running(
        job_id.clone(),
        crate::api::types::JobType::ServiceLifecycle,
        crate::api::types::JobScope::All,
        None,
        None,
        &now,
    )
    .to_db();
    state.db.insert_job(job).await.unwrap();
    state
        .db
        .finish_job(
            &job_id,
            "success",
            &now,
            &serde_json::json!({
            "targetDisplayTag": "1.2.3",
            "targets": [{"targetTag": "2.4.6"}],
            "action": "stop",
                "secretDiagnostic": "must not leave this endpoint",
                "progress": {
                    "phase": "done",
                    "message": "update finished",
                    "current": 1,
                    "total": 1,
                    "percent": 100,
                    "updatedAt": now,
                }
            }),
        )
        .await
        .unwrap();

    let compact = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/jobs?view=compact&limit=20")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(compact.status(), 200);
    let compact = response_json(compact).await;
    let item = &compact["jobs"][0];
    assert!(item.get("summary").is_none());
    assert!(item.get("secretDiagnostic").is_none());
    assert_eq!(item["targetVersion"].as_str(), Some("2.4.6"));
    assert_eq!(item["displayLabel"].as_str(), Some("停止任务"));
    assert_eq!(item["progress"]["percent"].as_u64(), Some(100));

    let default_response = app
        .oneshot(
            Request::builder()
                .uri("/api/jobs?limit=20")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    let default_response = response_json(default_response).await;
    assert_eq!(
        default_response["jobs"][0]["summary"]["secretDiagnostic"].as_str(),
        Some("must not leave this endpoint"),
    );
}

#[tokio::test]
async fn api_jobs_compact_projects_failed_stack_transition_reason() {
    let state = test_state(":memory:").await;
    let app = api::router(state.clone());
    let now = test_now_rfc3339();
    let job_id = ids::new_job_id();
    state
        .db
        .insert_job(
            crate::api::types::JobRecord::new_running(
                job_id.clone(),
                crate::api::types::JobType::Update,
                crate::api::types::JobScope::All,
                None,
                None,
                &now,
            )
            .to_db(),
        )
        .await
        .unwrap();
    state
        .db
        .finish_job(
            &job_id,
            "rolled_back",
            &now,
            &serde_json::json!({
                "stacks": [{
                    "update": {
                        "failureStep": "healthcheck",
                        "lastError": "container never became healthy"
                    }
                }],
                "secretDiagnostic": "must not leave this endpoint"
            }),
        )
        .await
        .unwrap();

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/jobs?view=compact&limit=20")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), 200);
    let response = response_json(response).await;
    let item = &response["jobs"][0];
    assert!(item.get("summary").is_none());
    assert_eq!(
        item["resultReason"]["summary"].as_str(),
        Some("健康检查失败，已回滚")
    );
    assert_eq!(
        item["resultReason"]["raw"].as_str(),
        Some("container never became healthy")
    );
}

#[tokio::test]
async fn homepage_nav_returns_single_read_model_with_resources_and_status() {
    let state = test_state(":memory:").await;
    let app = api::router(state.clone());

    let compose_path = format!("/tmp/dockrev-homepage-nav-{}.yml", ulid::Ulid::new());
    std::fs::write(
        &compose_path,
        r#"
services:
  api:
    image: ghcr.io/acme/api:5.2.1
    labels:
      - homepage.group=Brain
      - homepage.name=Acme API
      - homepage.icon=si-github
      - homepage.href=https://api.example.com
      - homepage.description=Primary API
  worker:
    image: ghcr.io/acme/worker:5.2.0
    labels:
      - homepage.group=Ops
      - homepage.name=Worker
      - homepage.description=No href should hide
"#,
    )
    .unwrap();
    let stack_id = seed_stack_from_compose(&state, "demo", &compose_path).await;
    let services = state.db.list_services_for_check(&stack_id).await.unwrap();
    let api_service = services.iter().find(|service| service.name == "api").unwrap();

    state
        .db
        .update_service_check_result(
            &api_service.id,
            Some("sha256:cur".to_string()),
            Some("5.2.1".to_string()),
            Some(serde_json::to_string(&vec!["5.2.1"]).unwrap()),
            Some("5.2.3".to_string()),
            Some("5.2.3".to_string()),
            Some("sha256:new".to_string()),
            Some("match".to_string()),
            Some(serde_json::to_string(&vec!["linux/amd64"]).unwrap()),
            None,
            None,
            &test_now_rfc3339(),
            &test_now_rfc3339(),
        )
        .await
        .unwrap();
    let sample_base = test_now_rfc3339();
    state
        .metrics
        .insert_samples(&[
            crate::db::ServiceResourceSampleInput {
                service_id: api_service.id.clone(),
                sampled_at: test_offset_rfc3339(&sample_base, time::Duration::seconds(-20)),
                cpu_percent: 10.0,
                mem_used_bytes: Some(100),
                mem_limit_bytes: Some(200),
                net_rx_bytes: Some(1_000),
                net_tx_bytes: Some(2_000),
                block_read_bytes: None,
                block_write_bytes: None,
                pids: Some(2),
                container_count: 1,
            },
            crate::db::ServiceResourceSampleInput {
                service_id: api_service.id.clone(),
                sampled_at: test_offset_rfc3339(&sample_base, time::Duration::seconds(-10)),
                cpu_percent: 12.5,
                mem_used_bytes: Some(120),
                mem_limit_bytes: Some(200),
                net_rx_bytes: Some(2_000),
                net_tx_bytes: Some(4_000),
                block_read_bytes: None,
                block_write_bytes: None,
                pids: Some(3),
                container_count: 1,
            },
        ])
        .await
        .unwrap();
    state
        .metrics
        .insert_samples(&[crate::db::ServiceResourceSampleInput {
            service_id: "orphaned-service".to_string(),
            sampled_at: test_offset_rfc3339(&sample_base, time::Duration::seconds(-10)),
            cpu_percent: 99.0,
            mem_used_bytes: Some(100),
            mem_limit_bytes: Some(200),
            net_rx_bytes: Some(1_000),
            net_tx_bytes: Some(2_000),
            block_read_bytes: None,
            block_write_bytes: None,
            pids: Some(2),
            container_count: 1,
        }])
        .await
        .unwrap();

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/homepage/nav")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let payload = response_json(resp).await;
    assert!(payload["generatedAt"].as_str().is_some());
    assert!(payload["lastCheckAt"].as_str().is_some());
    assert_eq!(payload["resourceSummary"]["enabled"].as_bool(), Some(true));
    let summary_services = payload["resourceSummary"]["services"]
        .as_array()
        .unwrap();
    let summary_api = summary_services
        .iter()
        .find(|row| row["serviceId"].as_str() == Some(api_service.id.as_str()))
        .unwrap();
    assert!(summary_services
        .iter()
        .all(|row| row["serviceId"].as_str() != Some("orphaned-service")));
    assert_eq!(summary_api["sampleCount"].as_u64(), Some(2));
    assert_eq!(payload["items"].as_array().unwrap().len(), 1);
    let item = &payload["items"].as_array().unwrap()[0];
    assert_eq!(item["serviceName"].as_str(), Some("api"));
    assert_eq!(item["homepage"]["name"].as_str(), Some("Acme API"));
    assert_eq!(item["candidate"]["tag"].as_str(), Some("5.2.3"));
    assert_eq!(item["resource"]["cpuPercent"].as_f64(), Some(12.5));
    let net_rx = item["resource"]["netRxRateBps"].as_f64().unwrap();
    assert!((net_rx - 100.0).abs() < 0.01, "unexpected net rx rate: {net_rx}");

    state
        .metrics
        .insert_samples(&[crate::db::ServiceResourceSampleInput {
            service_id: api_service.id.clone(),
            sampled_at: test_offset_rfc3339(&sample_base, time::Duration::seconds(-15)),
            cpu_percent: 11.0,
            mem_used_bytes: Some(110),
            mem_limit_bytes: Some(200),
            net_rx_bytes: Some(1_700),
            net_tx_bytes: Some(3_400),
            block_read_bytes: None,
            block_write_bytes: None,
            pids: Some(2),
            container_count: 1,
        }])
        .await
        .unwrap();
    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/homepage/nav")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), 200);
    let payload = response_json(response).await;
    let item = &payload["items"].as_array().unwrap()[0];
    let net_rx = item["resource"]["netRxRateBps"].as_f64().unwrap();
    assert!((net_rx - 60.0).abs() < 0.01, "unexpected late-sample rate: {net_rx}");

    let backup = state.db.get_backup_settings().await.unwrap();
    let mut resource_monitor = state.db.get_resource_monitor_settings().await.unwrap();
    resource_monitor.enabled = false;
    let schedules = state.db.get_schedule_settings().await.unwrap();
    let release_notes = state.db.get_release_notes_settings().await.unwrap();
    state
        .db
        .put_settings(
            &backup,
            &resource_monitor,
            &schedules,
            &release_notes,
            None,
            &test_now_rfc3339(),
        )
        .await
        .unwrap();

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/homepage/nav")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), 200);
    let payload = response_json(response).await;
    assert_eq!(payload["resourceSummary"]["enabled"].as_bool(), Some(false));
    assert!(payload["resourceSummary"]["services"]
        .as_array()
        .unwrap()
        .is_empty());
    let item = &payload["items"].as_array().unwrap()[0];
    assert!(item["resource"]["cpuPercent"].is_null());
    assert_eq!(item["resource"]["stale"].as_bool(), Some(true));
}

#[tokio::test]
#[ignore = "performance baseline; run explicitly in a quiet development or CI environment"]
async fn homepage_metrics_isolation() {
    let db_path = format!("/tmp/dockrev-homepage-perf-{}.sqlite3", ulid::Ulid::new());
    let state = test_state_with_authz(&db_path, Some("performance-user"), None, false).await;
    let app = api::router(state.clone());
    let compose_path = format!("/tmp/dockrev-homepage-perf-{}.yml", ulid::Ulid::new());
    let mut compose = "services:\n".to_string();
    for index in 0..51 {
        compose.push_str(&format!(
            "  service-{index}:\n    image: nginx:1.27\n    labels:\n      - homepage.group=Performance\n      - homepage.name=Service {index}\n      - homepage.href=https://service-{index}.example.test\n"
        ));
    }
    std::fs::write(&compose_path, compose).unwrap();
    let stack_id = seed_stack_from_compose(&state, "performance", &compose_path).await;
    let services = state.db.list_services_for_check(&stack_id).await.unwrap();
    assert_eq!(services.len(), 51);
    let primary_probe = rusqlite::Connection::open(&db_path).unwrap();
    let primary_data_version_before: i64 = primary_probe
        .query_row("PRAGMA data_version", [], |row| row.get(0))
        .unwrap();

    let now = time::OffsetDateTime::now_utc();
    let mut samples = Vec::with_capacity(services.len() * 2);
    for offset_seconds in [-10, -5] {
        let sampled_at = (now + time::Duration::seconds(offset_seconds))
            .format(&time::format_description::well_known::Rfc3339)
            .unwrap();
        for (index, service) in services.iter().enumerate() {
            samples.push(crate::db::ServiceResourceSampleInput {
                service_id: service.id.clone(),
                sampled_at: sampled_at.clone(),
                cpu_percent: 10.0 + index as f64,
                mem_used_bytes: Some(128 * 1024 * 1024),
                mem_limit_bytes: Some(1024 * 1024 * 1024),
                net_rx_bytes: Some((index as u64 + 1) * 1_000),
                net_tx_bytes: Some((index as u64 + 1) * 2_000),
                block_read_bytes: Some((index as u64 + 1) * 500),
                block_write_bytes: Some((index as u64 + 1) * 250),
                pids: Some(3),
                container_count: 1,
            });
        }
    }
    state.metrics.insert_samples(&samples).await.unwrap();

    let sampling = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(true));
    let sampling_batches = std::sync::Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let sampler_metrics = state.metrics.clone();
    let sampler_services = services
        .iter()
        .enumerate()
        .map(|(index, service)| (index, service.id.clone()))
        .collect::<Vec<_>>();
    let sampler_active = sampling.clone();
    let sampler_batches = sampling_batches.clone();
    let (sampling_started_tx, sampling_started_rx) = tokio::sync::oneshot::channel();
    let sampling_deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
    let sampler = tokio::spawn(async move {
        let mut tick = 0_i64;
        let mut sampling_started_tx = Some(sampling_started_tx);
        while sampler_active.load(std::sync::atomic::Ordering::Relaxed)
            && std::time::Instant::now() < sampling_deadline
        {
            let sampled_at = (time::OffsetDateTime::now_utc()
                + time::Duration::milliseconds(tick))
            .format(&time::format_description::well_known::Rfc3339)
            .unwrap();
            let batch = sampler_services
                .iter()
                .map(|(index, service_id)| crate::db::ServiceResourceSampleInput {
                    service_id: service_id.clone(),
                    sampled_at: sampled_at.clone(),
                    cpu_percent: 10.0 + *index as f64,
                    mem_used_bytes: Some(128 * 1024 * 1024),
                    mem_limit_bytes: Some(1024 * 1024 * 1024),
                    net_rx_bytes: Some((tick as u64 + 1) * (*index as u64 + 1) * 1_000),
                    net_tx_bytes: Some((tick as u64 + 1) * (*index as u64 + 1) * 2_000),
                    block_read_bytes: Some((tick as u64 + 1) * (*index as u64 + 1) * 500),
                    block_write_bytes: Some((tick as u64 + 1) * (*index as u64 + 1) * 250),
                    pids: Some(3),
                    container_count: 1,
                })
                .collect::<Vec<_>>();
            sampler_metrics.insert_samples(&batch).await.unwrap();
            sampler_batches.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
            if let Some(sender) = sampling_started_tx.take() {
                let _ = sender.send(());
            }
            tick += 1;
            tokio::task::yield_now().await;
        }
    });
    tokio::time::timeout(std::time::Duration::from_secs(2), sampling_started_rx)
        .await
        .expect("continuous metrics writer did not start")
        .expect("continuous metrics writer stopped before its first write");

    let mut requests = Vec::with_capacity(100);
    for _ in 0..100 {
        let app = app.clone();
        requests.push(tokio::spawn(async move {
            let started_at = std::time::Instant::now();
            let response = app
                .oneshot(
                    Request::builder()
                        .uri("/api/homepage/nav")
                        .header("X-Forwarded-User", "performance-user")
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(response.status(), 200);
            started_at.elapsed()
        }));
    }
    let mut latencies = Vec::with_capacity(requests.len());
    for request in requests {
        latencies.push(request.await.unwrap());
    }
    sampler.await.unwrap();
    assert!(
        sampling_batches.load(std::sync::atomic::Ordering::Relaxed) >= 2,
        "continuous metrics writer completed fewer than two batches"
    );
    let primary_data_version_after: i64 = primary_probe
        .query_row("PRAGMA data_version", [], |row| row.get(0))
        .unwrap();
    assert_eq!(
        primary_data_version_before, primary_data_version_after,
        "homepage navigation must not write the primary database"
    );
    latencies.sort_unstable();
    let p95 = latencies[(latencies.len() * 95).div_ceil(100) - 1];
    assert!(
        p95 <= std::time::Duration::from_millis(300),
        "homepage navigation p95 was {p95:?} under 51-service metrics load"
    );
}

#[tokio::test]
async fn stack_resource_usage_history_aggregates_active_services() {
    let state = test_state(":memory:").await;
    let app = api::router(state.clone());

    let compose_path = format!("/tmp/dockrev-stack-resource-history-{}.yml", ulid::Ulid::new());
    std::fs::write(
        &compose_path,
        r#"
services:
  web:
    image: nginx:1.27
  worker:
    image: busybox:1.36
  archived:
    image: busybox:1.35
"#,
    )
    .unwrap();
    let stack_id = seed_stack_from_compose(&state, "demo", &compose_path).await;
    let services = state.db.list_services_for_check(&stack_id).await.unwrap();
    let web_id = services
        .iter()
        .find(|service| service.name == "web")
        .unwrap()
        .id
        .clone();
    let worker_id = services
        .iter()
        .find(|service| service.name == "worker")
        .unwrap()
        .id
        .clone();
    let archived_id = services
        .iter()
        .find(|service| service.name == "archived")
        .unwrap()
        .id
        .clone();
    let archived_at = test_now_rfc3339();
    state
        .db
        .set_service_archived(
            &archived_id,
            true,
            Some("test"),
            &archived_at,
        )
        .await
        .unwrap();

    let sampled_at_1 = test_offset_from_now_rfc3339(time::Duration::minutes(-20));
    let sampled_at_2 = test_offset_from_now_rfc3339(time::Duration::minutes(-5));
    state
        .metrics
        .insert_samples(&[
            crate::db::ServiceResourceSampleInput {
                service_id: web_id.clone(),
                sampled_at: sampled_at_1.clone(),
                cpu_percent: 10.0,
                mem_used_bytes: Some(100),
                mem_limit_bytes: Some(200),
                net_rx_bytes: Some(1_000),
                net_tx_bytes: Some(2_000),
                block_read_bytes: Some(300),
                block_write_bytes: Some(400),
                pids: Some(5),
                container_count: 1,
            },
            crate::db::ServiceResourceSampleInput {
                service_id: worker_id.clone(),
                sampled_at: sampled_at_1.clone(),
                cpu_percent: 5.0,
                mem_used_bytes: Some(50),
                mem_limit_bytes: Some(100),
                net_rx_bytes: Some(500),
                net_tx_bytes: Some(700),
                block_read_bytes: Some(100),
                block_write_bytes: Some(200),
                pids: Some(3),
                container_count: 2,
            },
            crate::db::ServiceResourceSampleInput {
                service_id: web_id.clone(),
                sampled_at: sampled_at_2.clone(),
                cpu_percent: 20.0,
                mem_used_bytes: Some(120),
                mem_limit_bytes: Some(200),
                net_rx_bytes: Some(1_500),
                net_tx_bytes: Some(2_500),
                block_read_bytes: Some(500),
                block_write_bytes: Some(600),
                pids: Some(6),
                container_count: 1,
            },
            crate::db::ServiceResourceSampleInput {
                service_id: archived_id.clone(),
                sampled_at: sampled_at_1.clone(),
                cpu_percent: 100.0,
                mem_used_bytes: Some(999),
                mem_limit_bytes: Some(999),
                net_rx_bytes: Some(999),
                net_tx_bytes: Some(999),
                block_read_bytes: Some(999),
                block_write_bytes: Some(999),
                pids: Some(99),
                container_count: 9,
            },
        ])
        .await
        .unwrap();

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri(format!("/api/stacks/{stack_id}/resource-usage/history?window=1h"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let payload = response_json(resp).await;
    assert_eq!(payload["stackId"].as_str(), Some(stack_id.as_str()));
    assert_eq!(payload["window"].as_str(), Some("1h"));
    assert_eq!(payload["missing"].as_bool(), Some(false));
    assert_eq!(payload["staleAfterSeconds"].as_u64(), Some(60));
    assert!(payload.get("resolutionSeconds").is_none());
    let service_rows = payload["services"].as_array().unwrap();
    assert_eq!(service_rows.len(), 2);
    assert!(
        service_rows
            .iter()
            .all(|row| row["serviceId"].as_str() != Some(archived_id.as_str())),
        "archived services must be excluded from stack resource history"
    );
    let web_row = service_rows
        .iter()
        .find(|row| row["serviceId"].as_str() == Some(web_id.as_str()))
        .unwrap();
    assert_eq!(web_row["samples"].as_array().unwrap().len(), 2);
    let worker_row = service_rows
        .iter()
        .find(|row| row["serviceId"].as_str() == Some(worker_id.as_str()))
        .unwrap();
    assert_eq!(worker_row["samples"].as_array().unwrap().len(), 1);

    let samples = payload["samples"].as_array().unwrap();
    assert_eq!(samples.len(), 2);
    assert_eq!(samples[0]["sampledAt"].as_str(), Some(sampled_at_1.as_str()));
    assert_eq!(samples[0]["cpuPercent"].as_f64(), Some(15.0));
    assert_eq!(samples[0]["memUsedBytes"].as_u64(), Some(150));
    assert_eq!(samples[0]["memLimitBytes"].as_u64(), Some(300));
    assert_eq!(samples[0]["netRxBytes"].as_u64(), Some(1_500));
    assert_eq!(samples[0]["netTxBytes"].as_u64(), Some(2_700));
    assert_eq!(samples[0]["blockReadBytes"].as_u64(), Some(400));
    assert_eq!(samples[0]["blockWriteBytes"].as_u64(), Some(600));
    assert_eq!(samples[0]["pids"].as_u64(), Some(8));
    assert_eq!(samples[0]["containerCount"].as_u64(), Some(3));
    assert!(samples[0].get("netRxRateBps").is_none());

    assert_eq!(samples[1]["sampledAt"].as_str(), Some(sampled_at_2.as_str()));
    assert_eq!(samples[1]["cpuPercent"].as_f64(), Some(20.0));
    assert_eq!(samples[1]["memUsedBytes"].as_u64(), Some(120));
    assert_eq!(samples[1]["memLimitBytes"].as_u64(), Some(200));
    assert_eq!(samples[1]["pids"].as_u64(), Some(6));
    assert_eq!(samples[1]["containerCount"].as_u64(), Some(1));
    let rx_rate = samples[1]["netRxRateBps"].as_f64().unwrap();
    assert!((rx_rate - 500.0 / 900.0).abs() < 0.001, "unexpected rx rate: {rx_rate}");
    let tx_rate = samples[1]["netTxRateBps"].as_f64().unwrap();
    assert!((tx_rate - 500.0 / 900.0).abs() < 0.001, "unexpected tx rate: {tx_rate}");

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri(format!("/api/stacks/{stack_id}/resource-usage/history?window=7d"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let payload = response_json(resp).await;
    assert_eq!(payload["resolutionSeconds"].as_u64(), Some(60));

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri(format!("/api/stacks/{stack_id}/resource-usage/history?window=%207d%20"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let payload = response_json(resp).await;
    assert_eq!(payload["window"].as_str(), Some("7d"));
    assert_eq!(payload["resolutionSeconds"].as_u64(), Some(60));

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri(format!("/api/stacks/{stack_id}/resource-usage/history?window=2h"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 400);

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri(format!("/api/stacks/{stack_id}/resource-usage/events"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/settings")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    let settings = response_json(resp).await;
    let put = serde_json::json!({
        "backup": backup_settings_request(&settings),
        "resourceMonitor": {
            "enabled": false,
            "sampleIntervalSeconds": 60
        }
    });
    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .method("PUT")
                .uri("/api/settings")
                .header("content-type", "application/json")
                .body(Body::from(put.to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri(format!("/api/stacks/{stack_id}/resource-usage/history?window=1h"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 409);
    let payload = response_json(resp).await;
    assert_eq!(
        payload["error"]["details"]["reason"].as_str(),
        Some("resource_monitor_disabled")
    );

    let resp = app
        .oneshot(
            Request::builder()
                .uri(format!("/api/stacks/{stack_id}/resource-usage/events"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 409);
}

#[tokio::test]
async fn stack_resource_usage_events_emit_snapshot_and_ticks() {
    let runner = Arc::new(ResourceUsageStreamRunner::default());
    let state = test_state_with(":memory:", Arc::new(FakeRegistry), runner).await;
    let app = api::router(state.clone());

    let compose_path = format!("/tmp/dockrev-stack-resource-events-{}.yml", ulid::Ulid::new());
    std::fs::write(
        &compose_path,
        r#"
services:
  web:
    image: nginx:1.27
  archived:
    image: busybox:1.35
"#,
    )
    .unwrap();
    let stack_id = seed_stack_from_compose(&state, "demo", &compose_path).await;
    seed_discovered_project(&state, &stack_id, "demo-stack-resource-stream").await;
    let services = state.db.list_services_for_check(&stack_id).await.unwrap();
    let service_id = services
        .iter()
        .find(|service| service.name == "web")
        .unwrap()
        .id
        .clone();
    let archived_id = services
        .iter()
        .find(|service| service.name == "archived")
        .unwrap()
        .id
        .clone();
    let archived_at = test_now_rfc3339();
    state
        .db
        .set_service_archived(
            &archived_id,
            true,
            Some("test"),
            &archived_at,
        )
        .await
        .unwrap();

    let resp = app
        .oneshot(
            Request::builder()
                .uri(format!("/api/stacks/{stack_id}/resource-usage/events"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    assert_eq!(
        resp.headers()
            .get("content-type")
            .and_then(|value| value.to_str().ok()),
        Some("text/event-stream")
    );

    let mut body = resp.into_body();
    let snapshot =
        wait_for_sse_event(&mut body, "resource_usage_snapshot", Duration::from_secs(2)).await;
    let snapshot_data: serde_json::Value = serde_json::from_str(&snapshot.data).unwrap();
    assert_eq!(snapshot_data["stackId"].as_str(), Some(stack_id.as_str()));
    assert!(snapshot_data["sampledAt"].as_str().is_some());
    let snapshot_services = snapshot_data["services"].as_array().unwrap();
    assert_eq!(snapshot_services.len(), 1);
    assert_eq!(snapshot_services[0]["serviceId"].as_str(), Some(service_id.as_str()));
    assert_eq!(snapshot_services[0]["serviceName"].as_str(), Some("web"));
    assert_eq!(
        snapshot_services[0]["sample"]["sampledAt"].as_str(),
        snapshot_data["sampledAt"].as_str()
    );
    assert!(snapshot_data["sample"]["cpuPercent"].as_f64().unwrap_or_default() > 0.0);
    assert_eq!(snapshot_data["sample"]["containerCount"].as_u64(), Some(1));

    let tick = wait_for_sse_event(&mut body, "resource_usage_tick", Duration::from_secs(3)).await;
    let tick_data: serde_json::Value = serde_json::from_str(&tick.data).unwrap();
    assert_eq!(tick_data["stackId"].as_str(), Some(stack_id.as_str()));
    assert!(tick_data["sample"]["cpuPercent"].as_f64().unwrap_or_default() > 0.0);
}

#[tokio::test]
async fn stack_resource_usage_missing_stack_returns_empty_history_and_sse_error() {
    let state = test_state(":memory:").await;
    let app = api::router(state.clone());
    let compose_path = format!("/tmp/dockrev-stack-resource-missing-{}.yml", ulid::Ulid::new());
    std::fs::write(
        &compose_path,
        "services:\n  web:\n    image: nginx:1.27\n",
    )
    .unwrap();
    let stack_id = seed_stack_from_compose(&state, "missing-resource", &compose_path).await;
    let now = test_now_rfc3339();
    state
        .db
        .upsert_discovered_compose_project(crate::db::DiscoveredComposeProjectUpsert {
            project: "missing-resource".to_string(),
            stack_id: Some(stack_id.clone()),
            status: "missing".to_string(),
            last_seen_at: None,
            last_scan_at: now,
            last_error: Some("compose_files_missing".to_string()),
            last_config_files: Some(vec![compose_path.clone()]),
            unarchive_if_active: false,
        })
        .await
        .unwrap();

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri(format!("/api/stacks/{stack_id}/resource-usage/history?window=1h"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let payload = response_json(resp).await;
    assert_eq!(payload["missing"].as_bool(), Some(true));
    assert_eq!(payload["services"].as_array().unwrap().len(), 0);
    assert_eq!(payload["samples"].as_array().unwrap().len(), 0);

    let resp = app
        .oneshot(
            Request::builder()
                .uri(format!("/api/stacks/{stack_id}/resource-usage/events"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let mut body = resp.into_body();
    let event = wait_for_sse_event(&mut body, "resource_usage_error", Duration::from_secs(2)).await;
    let data: serde_json::Value = serde_json::from_str(&event.data).unwrap();
    assert_eq!(data["stackId"].as_str(), Some(stack_id.as_str()));
    assert_eq!(data["error"].as_str(), Some("stack_missing"));
}

#[tokio::test]
async fn stack_resource_usage_history_omits_mem_limit_without_positive_limits() {
    let state = test_state(":memory:").await;
    let app = api::router(state.clone());
    let compose_path = format!("/tmp/dockrev-stack-resource-memlimit-{}.yml", ulid::Ulid::new());
    std::fs::write(&compose_path, "services:\n  web:\n    image: nginx:1.27\n").unwrap();
    let stack_id = seed_stack_from_compose(&state, "demo", &compose_path).await;
    let service_id = state.db.list_services_for_check(&stack_id).await.unwrap()[0]
        .id
        .clone();
    let sampled_at = test_offset_from_now_rfc3339(time::Duration::minutes(-2));
    state
        .metrics
        .insert_samples(&[crate::db::ServiceResourceSampleInput {
            service_id,
            sampled_at,
            cpu_percent: 4.0,
            mem_used_bytes: Some(64),
            mem_limit_bytes: Some(0),
            net_rx_bytes: None,
            net_tx_bytes: None,
            block_read_bytes: None,
            block_write_bytes: None,
            pids: Some(2),
            container_count: 1,
        }])
        .await
        .unwrap();

    let resp = app
        .oneshot(
            Request::builder()
                .uri(format!("/api/stacks/{stack_id}/resource-usage/history?window=1h"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let payload = response_json(resp).await;
    let sample = &payload["samples"][0];
    assert_eq!(sample["memUsedBytes"].as_u64(), Some(64));
    assert!(sample.get("memLimitBytes").is_none());
}

#[derive(Clone, Default)]
struct StackResourceMultiServiceRunner;

#[async_trait::async_trait]
impl CommandRunner for StackResourceMultiServiceRunner {
    async fn run(&self, spec: CommandSpec, _timeout: Duration) -> anyhow::Result<CommandOutput> {
        let args = spec.args;
        if args.first().map(String::as_str) == Some("ps")
            && args.get(1).map(String::as_str) == Some("-q")
        {
            return Ok(CommandOutput {
                status: 0,
                stdout: "cid-web\ncid-worker\n".to_string(),
                stderr: String::new(),
            });
        }
        if args.first().map(String::as_str) == Some("inspect")
            && args.get(1).map(String::as_str) == Some("--format")
            && args.get(2).map(String::as_str)
                == Some("{{.Id}}\t{{index .Config.Labels \"com.docker.compose.service\"}}")
        {
            return Ok(CommandOutput {
                status: 0,
                stdout: "cid-web\tweb\ncid-worker\tworker\n".to_string(),
                stderr: String::new(),
            });
        }
        if args.first().map(String::as_str) == Some("stats")
            && args.get(1).map(String::as_str) == Some("--no-stream")
        {
            let web = serde_json::json!({
                "ID": "cid-web",
                "CPUPerc": "10.0%",
                "MemUsage": "100MiB / 512MiB",
                "NetIO": "10MiB / 5MiB",
                "BlockIO": "2MiB / 4MiB",
                "PIDs": "3",
            });
            let worker = serde_json::json!({
                "ID": "cid-worker",
                "CPUPerc": "20.0%",
                "MemUsage": "50MiB / 256MiB",
                "NetIO": "1MiB / 2MiB",
                "BlockIO": "1MiB / 1MiB",
                "PIDs": "2",
            });
            return Ok(CommandOutput {
                status: 0,
                stdout: format!("{web}\n{worker}\n"),
                stderr: String::new(),
            });
        }
        Ok(CommandOutput {
            status: 1,
            stdout: String::new(),
            stderr: format!("unexpected command args: {:?}", args),
        })
    }
}

#[tokio::test]
async fn stack_resource_usage_events_aggregate_multiple_services() {
    let state = test_state_with(
        ":memory:",
        Arc::new(FakeRegistry),
        Arc::new(StackResourceMultiServiceRunner),
    )
    .await;
    let app = api::router(state.clone());
    let compose_path = format!("/tmp/dockrev-stack-resource-multi-{}.yml", ulid::Ulid::new());
    std::fs::write(
        &compose_path,
        "services:\n  web:\n    image: nginx:1.27\n  worker:\n    image: busybox:1.36\n",
    )
    .unwrap();
    let stack_id = seed_stack_from_compose(&state, "demo", &compose_path).await;
    seed_discovered_project(&state, &stack_id, "demo-stack-resource-multi").await;

    let resp = app
        .oneshot(
            Request::builder()
                .uri(format!("/api/stacks/{stack_id}/resource-usage/events"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let mut body = resp.into_body();
    let snapshot =
        wait_for_sse_event(&mut body, "resource_usage_snapshot", Duration::from_secs(3)).await;
    let data: serde_json::Value = serde_json::from_str(&snapshot.data).unwrap();
    let services = data["services"].as_array().unwrap();
    assert_eq!(services.len(), 2);
    assert_eq!(services[0]["serviceName"].as_str(), Some("web"));
    assert_eq!(services[1]["serviceName"].as_str(), Some("worker"));
    assert_eq!(data["sample"]["cpuPercent"].as_f64(), Some(30.0));
    assert_eq!(data["sample"]["pids"].as_u64(), Some(5));
    assert_eq!(data["sample"]["containerCount"].as_u64(), Some(2));

    let tick = wait_for_sse_event(&mut body, "resource_usage_tick", Duration::from_secs(3)).await;
    let tick_data: serde_json::Value = serde_json::from_str(&tick.data).unwrap();
    assert_eq!(tick_data["services"].as_array().unwrap().len(), 2);
    assert_eq!(tick_data["sample"]["containerCount"].as_u64(), Some(2));
}

#[tokio::test]
async fn stack_resource_usage_events_report_archived_and_empty_stacks() {
    let state = test_state(":memory:").await;
    let app = api::router(state.clone());
    let compose_path = format!("/tmp/dockrev-stack-resource-terminal-{}.yml", ulid::Ulid::new());
    std::fs::write(&compose_path, "services:\n  web:\n    image: nginx:1.27\n").unwrap();
    let archived_at = test_now_rfc3339();

    let archived_stack_id = seed_stack_from_compose(&state, "archived", &compose_path).await;
    state
        .db
        .set_stack_archived(
            &archived_stack_id,
            true,
            Some("test"),
            &archived_at,
        )
        .await
        .unwrap();
    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri(format!("/api/stacks/{archived_stack_id}/resource-usage/events"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let mut body = resp.into_body();
    let event = wait_for_sse_event(&mut body, "resource_usage_error", Duration::from_secs(2)).await;
    let data: serde_json::Value = serde_json::from_str(&event.data).unwrap();
    assert_eq!(data["error"].as_str(), Some("stack_archived"));

    let empty_stack_id = seed_stack_from_compose(&state, "empty", &compose_path).await;
    let service_id = state.db.list_services_for_check(&empty_stack_id).await.unwrap()[0]
        .id
        .clone();
    state
        .db
        .set_service_archived(
            &service_id,
            true,
            Some("test"),
            &archived_at,
        )
        .await
        .unwrap();
    let resp = app
        .oneshot(
            Request::builder()
                .uri(format!("/api/stacks/{empty_stack_id}/resource-usage/events"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let mut body = resp.into_body();
    let event = wait_for_sse_event(&mut body, "resource_usage_error", Duration::from_secs(2)).await;
    let data: serde_json::Value = serde_json::from_str(&event.data).unwrap();
    assert_eq!(data["error"].as_str(), Some("stack_has_no_services"));
}

#[tokio::test]
async fn stack_resource_usage_events_emit_monitor_disabled_mid_stream() {
    let runner = Arc::new(ResourceUsageStreamRunner::default());
    let state = test_state_with(":memory:", Arc::new(FakeRegistry), runner).await;
    let app = api::router(state.clone());
    let compose_path = format!("/tmp/dockrev-stack-resource-disable-{}.yml", ulid::Ulid::new());
    std::fs::write(&compose_path, "services:\n  web:\n    image: nginx:1.27\n").unwrap();
    let stack_id = seed_stack_from_compose(&state, "demo", &compose_path).await;
    seed_discovered_project(&state, &stack_id, "demo-stack-resource-disable").await;

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri(format!("/api/stacks/{stack_id}/resource-usage/events"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let mut body = resp.into_body();
    let _ = wait_for_sse_event(&mut body, "resource_usage_snapshot", Duration::from_secs(2)).await;

    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/settings")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    let settings = response_json(resp).await;
    let put = serde_json::json!({
        "backup": backup_settings_request(&settings),
        "resourceMonitor": {
            "enabled": false,
            "sampleIntervalSeconds": 5
        }
    });
    let resp = app
        .oneshot(
            Request::builder()
                .method("PUT")
                .uri("/api/settings")
                .header("content-type", "application/json")
                .body(Body::from(put.to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);

    let event = wait_for_sse_event(&mut body, "resource_usage_error", Duration::from_secs(8)).await;
    let data: serde_json::Value = serde_json::from_str(&event.data).unwrap();
    assert_eq!(data["error"].as_str(), Some("resource_monitor_disabled"));
}
