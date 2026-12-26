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

    let now = time::OffsetDateTime::now_utc();
    let sampled_at_1 = format_test_rfc3339(now - time::Duration::minutes(20));
    let sampled_at_2 = format_test_rfc3339(now - time::Duration::minutes(5));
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

    let rollup_samples = payload["samples"].as_array().unwrap();
    assert_eq!(rollup_samples.len(), 2);
    let mut rollup_cpus = rollup_samples
        .iter()
        .map(|sample| sample["cpuPercent"].as_f64().unwrap())
        .collect::<Vec<_>>();
    rollup_cpus.sort_by(|left, right| left.partial_cmp(right).unwrap());
    assert_eq!(rollup_cpus, vec![15.0, 20.0]);
    assert_eq!(payload["services"].as_array().unwrap().len(), 2);
    assert!(
        payload["services"]
            .as_array()
            .unwrap()
            .iter()
            .all(|row| row["serviceId"].as_str() != Some(archived_id.as_str())),
        "archived services must be excluded from rollup history"
    );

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

    for (window, expected_resolution) in [("3m", None), ("24h", Some(60u64)), ("30d", Some(300u64))] {
        let resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri(format!("/api/stacks/{stack_id}/resource-usage/history?window={window}"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), 200, "window {window} should succeed");
        let payload = response_json(resp).await;
        assert_eq!(payload["window"].as_str(), Some(window));
        assert_eq!(payload["resolutionSeconds"].as_u64(), expected_resolution);
        if window == "3m" {
            assert_eq!(payload["samples"].as_array().unwrap().len(), 0);
        } else if window == "30d" {
            assert_eq!(payload["services"].as_array().unwrap().len(), 2);
            assert_eq!(payload["samples"].as_array().unwrap().len(), 2);
        }
    }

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
        .clone()
        .oneshot(
            Request::builder()
                .uri(format!("/api/stacks/{stack_id}/resource-usage/events"))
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

    let tick = wait_for_sse_event(&mut body, "resource_usage_tick", Duration::from_secs(10)).await;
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
        wait_for_sse_event(&mut body, "resource_usage_snapshot", Duration::from_secs(10)).await;
    let data: serde_json::Value = serde_json::from_str(&snapshot.data).unwrap();
    let services = data["services"].as_array().unwrap();
    assert_eq!(services.len(), 2);
    assert_eq!(services[0]["serviceName"].as_str(), Some("web"));
    assert_eq!(services[1]["serviceName"].as_str(), Some("worker"));
    assert_eq!(data["sample"]["cpuPercent"].as_f64(), Some(30.0));
    assert_eq!(data["sample"]["pids"].as_u64(), Some(5));
    assert_eq!(data["sample"]["containerCount"].as_u64(), Some(2));

    let tick = wait_for_sse_event(&mut body, "resource_usage_tick", Duration::from_secs(10)).await;
    let tick_data: serde_json::Value = serde_json::from_str(&tick.data).unwrap();
    assert!(!tick_data["services"].as_array().unwrap().is_empty());
    assert_eq!(tick_data["sample"]["containerCount"].as_u64(), Some(2));
}

#[derive(Clone, Default)]
struct StackResourcePartialFailureRunner;

#[async_trait::async_trait]
impl CommandRunner for StackResourcePartialFailureRunner {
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
            return Ok(CommandOutput {
                status: 0,
                stdout: format!("{web}\n"),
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
async fn stack_resource_usage_events_report_per_service_errors_without_dropping_healthy_samples() {
    let state = test_state_with(
        ":memory:",
        Arc::new(FakeRegistry),
        Arc::new(StackResourcePartialFailureRunner),
    )
    .await;
    let app = api::router(state.clone());
    let compose_path = format!("/tmp/dockrev-stack-resource-partial-{}.yml", ulid::Ulid::new());
    std::fs::write(
        &compose_path,
        "services:\n  web:\n    image: nginx:1.27\n  worker:\n    image: busybox:1.36\n",
    )
    .unwrap();
    let stack_id = seed_stack_from_compose(&state, "demo", &compose_path).await;
    seed_discovered_project(&state, &stack_id, "demo-stack-resource-partial").await;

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
        wait_for_sse_event(&mut body, "resource_usage_snapshot", Duration::from_secs(10)).await;
    let data: serde_json::Value = serde_json::from_str(&snapshot.data).unwrap();
    let services = data["services"].as_array().unwrap();
    assert_eq!(services.len(), 2);
    let web = services
        .iter()
        .find(|row| row["serviceName"].as_str() == Some("web"))
        .unwrap();
    assert!(web["sample"].is_object());
    let worker = services
        .iter()
        .find(|row| row["serviceName"].as_str() == Some("worker"))
        .unwrap();
    assert!(worker["sample"].is_null());
    assert_eq!(data["sample"]["cpuPercent"].as_f64(), Some(10.0));
    assert_eq!(data["sample"]["containerCount"].as_u64(), Some(1));

    let mut tick_data = None;
    for _ in 0..3 {
        let tick = wait_for_sse_event(&mut body, "resource_usage_tick", Duration::from_secs(10)).await;
        let parsed: serde_json::Value = serde_json::from_str(&tick.data).unwrap();
        let worker_row = parsed["services"]
            .as_array()
            .unwrap()
            .iter()
            .find(|row| row["serviceName"].as_str() == Some("worker"));
        if worker_row.and_then(|row| row["error"].as_str()).is_some() {
            tick_data = Some(parsed);
            break;
        }
    }
    let tick_data = tick_data.expect("worker per-service error tick");
    let worker = tick_data["services"]
        .as_array()
        .unwrap()
        .iter()
        .find(|row| row["serviceName"].as_str() == Some("worker"))
        .unwrap();
    assert!(worker["sample"].is_null());
    assert_eq!(
        worker["error"].as_str(),
        Some("runtime_stats_unavailable")
    );
    assert_eq!(tick_data["sample"]["cpuPercent"].as_f64(), Some(10.0));
    assert_eq!(tick_data["sample"]["containerCount"].as_u64(), Some(1));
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

    let archived_service_id = state.db.list_services_for_check(&archived_stack_id).await.unwrap()[0]
        .id
        .clone();
    let archived_sample_at = test_offset_from_now_rfc3339(time::Duration::seconds(-30));
    state
        .metrics
        .insert_samples(&[crate::db::ServiceResourceSampleInput {
            service_id: archived_service_id,
            sampled_at: archived_sample_at.clone(),
            cpu_percent: 12.0,
            mem_used_bytes: Some(64),
            mem_limit_bytes: Some(128),
            net_rx_bytes: Some(10),
            net_tx_bytes: Some(20),
            block_read_bytes: Some(30),
            block_write_bytes: Some(40),
            pids: Some(2),
            container_count: 1,
        }])
        .await
        .unwrap();
    let resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri(format!("/api/stacks/{archived_stack_id}/resource-usage/history?window=1h"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let payload = response_json(resp).await;
    assert_eq!(payload["services"].as_array().unwrap().len(), 1);
    assert_eq!(payload["services"][0]["samples"].as_array().unwrap().len(), 1);
    assert_eq!(payload["samples"].as_array().unwrap().len(), 1);
    assert_eq!(payload["samples"][0]["sampledAt"].as_str(), Some(archived_sample_at.as_str()));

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
        .clone()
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

    let resp = app
        .oneshot(
            Request::builder()
                .uri(format!("/api/stacks/{empty_stack_id}/resource-usage/history?window=1h"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), 200);
    let payload = response_json(resp).await;
    assert_eq!(payload["missing"].as_bool(), Some(false));
    assert_eq!(payload["services"].as_array().unwrap().len(), 0);
    assert_eq!(payload["samples"].as_array().unwrap().len(), 0);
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
