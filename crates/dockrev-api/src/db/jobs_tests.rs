use std::{
    collections::BTreeMap,
    path::Path,
    sync::Mutex,
    time::{Duration, Instant},
};

use super::*;

fn job(id: &str, job_type: JobType, status: &str, created_at: &str) -> JobListItem {
    JobListItem {
        id: id.to_string(),
        r#type: job_type,
        scope: JobScope::All,
        stack_id: None,
        service_id: None,
        status: status.to_string(),
        created_at: created_at.to_string(),
        created_by: "test".to_string(),
        reason: "test".to_string(),
        started_at: None,
        finished_at: None,
        allow_arch_mismatch: false,
        backup_mode: "inherit".to_string(),
        summary_json: serde_json::json!({}),
    }
}

#[tokio::test]
async fn claim_next_queued_job_query_uses_the_composite_index() {
    let db = Db::open(Path::new(":memory:")).await.unwrap();
    let plan = db
        .call(|conn| {
            let sql = format!("EXPLAIN QUERY PLAN {CLAIM_NEXT_QUEUED_JOB_SQL}");
            let mut stmt = conn.prepare(&sql)?;
            let rows = stmt.query_map(
                params![JobType::GitHubPackagesWebhookSyncRepo.as_str()],
                |row| row.get::<_, String>(3),
            )?;
            Ok(rows.collect::<Result<Vec<_>, _>>()?)
        })
        .await
        .unwrap()
        .join("\n");

    assert!(
        plan.contains("idx_jobs_type_status_created_at_id"),
        "{plan}"
    );
    assert!(!plan.contains("SCAN jobs"), "{plan}");
    assert!(!plan.contains("USE TEMP B-TREE"), "{plan}");
}

#[tokio::test]
async fn claim_next_queued_job_filters_and_claims_in_fifo_order() {
    let db = Db::open(Path::new(":memory:")).await.unwrap();
    let job_type = JobType::GitHubPackagesWebhookSyncRepo;

    db.insert_job(job(
        "other-type-first",
        JobType::RepoLinkBackfill,
        "queued",
        "2026-01-01T00:00:00Z",
    ))
    .await
    .unwrap();
    db.insert_job(job(
        "already-running",
        JobType::GitHubPackagesWebhookSyncRepo,
        "running",
        "2026-01-01T00:00:00Z",
    ))
    .await
    .unwrap();
    db.insert_job(job(
        "queue-b",
        JobType::GitHubPackagesWebhookSyncRepo,
        "queued",
        "2026-01-01T00:01:00Z",
    ))
    .await
    .unwrap();
    db.insert_job(job(
        "queue-a",
        JobType::GitHubPackagesWebhookSyncRepo,
        "queued",
        "2026-01-01T00:01:00Z",
    ))
    .await
    .unwrap();

    let claimed = db
        .claim_next_queued_job_by_type(job_type, "2026-01-01T00:02:00Z")
        .await
        .unwrap()
        .unwrap();

    assert_eq!(claimed.id, "queue-a");
    assert_eq!(claimed.status, "running");
    assert_eq!(claimed.started_at.as_deref(), Some("2026-01-01T00:02:00Z"));
    assert_eq!(
        db.get_job("queue-a").await.unwrap().unwrap().status,
        "running"
    );
    assert_eq!(
        db.get_job("queue-b").await.unwrap().unwrap().status,
        "queued"
    );
    assert_eq!(
        db.get_job("other-type-first")
            .await
            .unwrap()
            .unwrap()
            .status,
        "queued"
    );
}

#[tokio::test]
async fn recovery_incomplete_metadata_never_replaces_a_committed_archive_summary() {
    let db = Db::open(Path::new(":memory:")).await.unwrap();
    db.insert_job(job(
        "job-evidence-already-committed",
        JobType::Update,
        "running",
        "2026-01-01T00:00:00Z",
    ))
    .await
    .unwrap();
    let committed_summary = serde_json::json!({
        "rollbackEvidence": {"status": "available", "archiveSizeBytes": 7}
    });
    db.finish_job_with_archive(
        "job-evidence-already-committed",
        "rolled_back",
        "2026-01-01T00:01:00Z",
        &committed_summary,
        Some(b"archive".to_vec()),
    )
    .await
    .unwrap();

    let updated = db
        .mark_rollback_evidence_incomplete_if_archive_absent(
            "job-evidence-already-committed",
            &serde_json::json!({"status": "incomplete", "errors": ["recovery failed"]}),
        )
        .await
        .unwrap();

    assert!(!updated);
    assert_eq!(
        db.get_job("job-evidence-already-committed")
            .await
            .unwrap()
            .unwrap()
            .summary_json["rollbackEvidence"]["status"],
        "available"
    );
    assert_eq!(
        db.get_rollback_evidence_archive("job-evidence-already-committed")
            .await
            .unwrap()
            .unwrap(),
        b"archive"
    );
}

#[tokio::test]
async fn recovery_does_not_copy_legacy_state_error_or_unbounded_services() {
    let db = Db::open(Path::new(":memory:")).await.unwrap();
    let mut legacy_job = job(
        "job-legacy-evidence-summary",
        JobType::Update,
        "running",
        "2026-01-01T00:00:00Z",
    );
    legacy_job.summary_json = serde_json::json!({
        "rollbackEvidence": {
            "status": "incomplete",
            "failedCandidates": 1,
            "services": [{
                "serviceId": "s".repeat(300),
                "candidateId": "candidate-a",
                "healthStatus": "unhealthy",
                "stateError": "legacy docker state error private marker",
                "logsTruncated": true,
                "captureErrors": vec!["capture error"; 5]
            }],
            "errors": []
        }
    });
    db.insert_job(legacy_job).await.unwrap();

    let updated = db
        .mark_rollback_evidence_incomplete_if_archive_absent(
            "job-legacy-evidence-summary",
            &serde_json::json!({
                "status": "incomplete",
                "failedCandidates": 1,
                "services": [],
                "errors": ["manifest: unreadable"]
            }),
        )
        .await
        .unwrap();

    assert!(updated);
    let summary = db
        .get_job("job-legacy-evidence-summary")
        .await
        .unwrap()
        .unwrap()
        .summary_json;
    let services = summary["rollbackEvidence"]["services"].as_array().unwrap();
    assert_eq!(services.len(), 1);
    assert!(services[0].get("stateError").is_none());
    assert_eq!(
        services[0]["serviceId"].as_str().unwrap().chars().count(),
        256
    );
    assert_eq!(services[0]["captureErrors"].as_array().unwrap().len(), 4);
}

#[tokio::test]
async fn recovery_archive_attach_never_replaces_a_committed_archive_or_summary() {
    let root = std::env::temp_dir().join(format!(
        "dockrev-job-evidence-attach-race-{}",
        ulid::Ulid::new()
    ));
    std::fs::create_dir_all(&root).unwrap();
    let db = Db::open(&root.join("dockrev.sqlite")).await.unwrap();
    let job_id = "job-evidence-attach-race";
    db.insert_job(job(
        job_id,
        JobType::Update,
        "running",
        "2026-01-01T00:00:00Z",
    ))
    .await
    .unwrap();

    let committed_summary = serde_json::json!({
        "result": "original",
        "rollbackEvidence": {
            "status": "available",
            "archiveSizeBytes": 7,
            "origin": "finalizer"
        }
    });
    db.finish_job_with_archive(
        job_id,
        "rolled_back",
        "2026-01-01T00:01:00Z",
        &committed_summary,
        Some(b"archive".to_vec()),
    )
    .await
    .unwrap();

    let replacement = root.join("replacement.tar.zst");
    tokio::fs::write(&replacement, b"replacement archive")
        .await
        .unwrap();
    let attached = db
        .attach_rollback_evidence_archive_from_file(
            job_id,
            &replacement,
            &serde_json::json!({
                "status": "available",
                "archiveSizeBytes": 19,
                "origin": "recovery"
            }),
        )
        .await
        .unwrap();

    assert!(!attached);
    let job = db.get_job(job_id).await.unwrap().unwrap();
    assert_eq!(job.summary_json, committed_summary);
    assert_eq!(
        db.get_rollback_evidence_archive(job_id)
            .await
            .unwrap()
            .unwrap(),
        b"archive"
    );

    let _ = tokio::fs::remove_dir_all(root).await;
}

#[tokio::test]
async fn rollback_evidence_migration_and_recovery() {
    let root = std::env::temp_dir().join(format!("dockrev-job-evidence-{}", ulid::Ulid::new()));
    std::fs::create_dir_all(&root).unwrap();
    let db_path = root.join("dockrev.sqlite");
    // Open against a pre-evidence jobs table to exercise the nullable BLOB migration itself.
    {
        let conn = rusqlite::Connection::open(&db_path).unwrap();
        conn.execute_batch(
            r#"
CREATE TABLE jobs (
  id TEXT PRIMARY KEY NOT NULL,
  type TEXT NOT NULL,
  scope TEXT NOT NULL,
  stack_id TEXT,
  service_id TEXT,
  status TEXT NOT NULL,
  allow_arch_mismatch INTEGER NOT NULL,
  backup_mode TEXT NOT NULL,
  created_by TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT,
  summary_json TEXT NOT NULL
);
"#,
        )
        .unwrap();
    }
    let db = Db::open(&db_path).await.unwrap();
    let has_archive_column = db
        .call(|conn| {
            let mut statement = conn.prepare("PRAGMA table_info(jobs)")?;
            let names = statement.query_map([], |row| row.get::<_, String>(1))?;
            Ok(names
                .collect::<Result<Vec<_>, _>>()?
                .iter()
                .any(|name| name == "rollback_evidence_tar_zstd"))
        })
        .await
        .unwrap();
    assert!(has_archive_column);
    db.insert_job(job(
        "job-recover",
        JobType::Update,
        "rolled_back",
        "2026-08-28T00:00:00Z",
    ))
    .await
    .unwrap();

    let spool = crate::rollback_evidence::spool_root(&db_path)
        .join("job-recover")
        .join("service-a")
        .join("candidate-a");
    tokio::fs::create_dir_all(&spool).await.unwrap();
    tokio::fs::write(
        spool.join("state.json"),
        br#"{"Status":"running","ExitCode":1,"RestartCount":1}"#,
    )
    .await
    .unwrap();
    tokio::fs::write(spool.join("health.log"), b"[]")
        .await
        .unwrap();
    tokio::fs::write(spool.join("container.log"), b"candidate line\n")
        .await
        .unwrap();
    let manifest = vec![crate::rollback_evidence::EvidenceMetadata {
        service_id: "service-a".to_string(),
        candidate_id: "candidate-a".to_string(),
        health_status: "starting".to_string(),
        logs_bytes: 15,
        ..Default::default()
    }];
    tokio::fs::write(
        spool
            .parent()
            .unwrap()
            .parent()
            .unwrap()
            .join("manifest.json"),
        serde_json::to_vec(&manifest).unwrap(),
    )
    .await
    .unwrap();

    crate::rollback_evidence::recover_orphaned_evidence(&db, &db_path).await;

    let archive = db
        .get_rollback_evidence_archive("job-recover")
        .await
        .unwrap()
        .expect("recovered archive");
    assert!(!archive.is_empty());
    let recovered = db.get_job("job-recover").await.unwrap().unwrap();
    assert_eq!(
        recovered.summary_json["rollbackEvidence"]["status"],
        "available"
    );
    assert!(
        !crate::rollback_evidence::spool_root(&db_path)
            .join("job-recover")
            .exists()
    );

    db.finish_job(
        "job-recover",
        "rolled_back",
        "2026-08-28T00:01:00Z",
        &serde_json::json!({ "result": "retained" }),
    )
    .await
    .unwrap();
    assert_eq!(
        db.get_rollback_evidence_archive("job-recover")
            .await
            .unwrap()
            .unwrap(),
        archive
    );
    let _ = tokio::fs::remove_dir_all(root).await;
}

#[tokio::test]
async fn finishing_a_job_can_persist_its_notification_in_the_same_transaction() {
    let db = Db::open(Path::new(":memory:")).await.unwrap();
    db.insert_job(job(
        "job-notification",
        JobType::Update,
        "running",
        "2026-09-27T00:00:00Z",
    ))
    .await
    .unwrap();

    db.finish_job_with_archive_and_settlement_and_notification(
        "job-notification",
        "success",
        "2026-09-27T00:01:00Z",
        &serde_json::json!({"message": "done"}),
        None,
        None,
        Some(&NotificationItemDraft {
            id: "notification-job-notification".to_string(),
            kind: NOTIFICATION_KIND_JOB_FINISHED.to_string(),
            identity_key: "job_finished:job-notification".to_string(),
            title: "任务已成功".to_string(),
            body: "任务成功：done".to_string(),
            target_url: "/queue/job-notification".to_string(),
            source_job_id: Some("job-notification".to_string()),
            created_at: "2026-09-27T00:01:00Z".to_string(),
        }),
    )
    .await
    .unwrap();

    let page = db
        .list_notification_items(50, None, "2026-09-27T00:02:00Z")
        .await
        .unwrap();
    assert_eq!(page.unread_count, 1);
    assert_eq!(
        page.items[0].source_job_id.as_deref(),
        Some("job-notification")
    );
}

#[tokio::test]
async fn finishing_a_job_returns_the_persisted_notification_event_decision() {
    let db = Db::open(Path::new(":memory:")).await.unwrap();
    db.insert_job(job(
        "job-notification-disabled",
        JobType::Update,
        "running",
        "2026-09-27T00:00:00Z",
    ))
    .await
    .unwrap();
    let mut settings = db.get_notification_settings().await.unwrap();
    settings.event_update_enabled = false;
    db.put_notification_settings(&settings, "2026-09-27T00:00:00Z")
        .await
        .unwrap();

    let decision = db
        .finish_job_with_archive_and_settlement_and_notification(
            "job-notification-disabled",
            "success",
            "2026-09-27T00:01:00Z",
            &serde_json::json!({"message": "done"}),
            None,
            None,
            Some(&NotificationItemDraft {
                id: "notification-job-notification-disabled".to_string(),
                kind: NOTIFICATION_KIND_JOB_FINISHED.to_string(),
                identity_key: "job_finished:job-notification-disabled".to_string(),
                title: "任务已成功".to_string(),
                body: "任务成功：done".to_string(),
                target_url: "/queue/job-notification-disabled".to_string(),
                source_job_id: Some("job-notification-disabled".to_string()),
                created_at: "2026-09-27T00:01:00Z".to_string(),
            }),
        )
        .await
        .unwrap();

    assert_eq!(decision, Some(false));
    assert_eq!(
        db.list_notification_items(50, None, "2026-09-27T00:02:00Z")
            .await
            .unwrap()
            .unread_count,
        0
    );
}

#[tokio::test]
async fn finishing_a_check_job_enqueues_notification_dispatch_in_the_same_transaction() {
    let db = Db::open(Path::new(":memory:")).await.unwrap();
    db.insert_job(job(
        "check-notification-outbox",
        JobType::Check,
        "running",
        "2026-09-27T00:00:00Z",
    ))
    .await
    .unwrap();

    db.finish_job(
        "check-notification-outbox",
        "success",
        "2026-09-27T00:01:00Z",
        &serde_json::json!({"newVersions": []}),
    )
    .await
    .unwrap();

    let pending = db
        .list_pending_check_notification_dispatches()
        .await
        .unwrap();
    assert_eq!(pending.len(), 1);
    assert_eq!(pending[0].job_id, "check-notification-outbox");
    assert_eq!(pending[0].reason, "test");
    assert_eq!(pending[0].summary["newVersions"], serde_json::json!([]));

    db.mark_check_notification_dispatch_processed(
        "check-notification-outbox",
        "2026-09-27T00:02:00Z",
    )
    .await
    .unwrap();
    assert!(
        db.list_pending_check_notification_dispatches()
            .await
            .unwrap()
            .is_empty()
    );
}

#[test]
fn slow_job_claim_warning_is_thresholded_and_rate_limited_by_type() {
    let warned_at_by_type = Mutex::new(BTreeMap::new());
    let now = Instant::now();

    assert!(!should_emit_slow_job_claim_warning(
        &warned_at_by_type,
        "github_packages_webhook_sync_repo",
        SLOW_JOB_CLAIM_WARN_THRESHOLD.saturating_sub(Duration::from_millis(1)),
        now,
    ));
    assert!(should_emit_slow_job_claim_warning(
        &warned_at_by_type,
        "github_packages_webhook_sync_repo",
        SLOW_JOB_CLAIM_WARN_THRESHOLD,
        now,
    ));
    assert!(!should_emit_slow_job_claim_warning(
        &warned_at_by_type,
        "github_packages_webhook_sync_repo",
        SLOW_JOB_CLAIM_WARN_THRESHOLD,
        now + Duration::from_secs(59),
    ));
    assert!(should_emit_slow_job_claim_warning(
        &warned_at_by_type,
        "repo_link_backfill",
        SLOW_JOB_CLAIM_WARN_THRESHOLD,
        now + Duration::from_secs(59),
    ));
    assert!(should_emit_slow_job_claim_warning(
        &warned_at_by_type,
        "github_packages_webhook_sync_repo",
        SLOW_JOB_CLAIM_WARN_THRESHOLD,
        now + SLOW_JOB_CLAIM_WARN_INTERVAL,
    ));
}

#[tokio::test]
async fn slow_job_claim_warning_limiter_is_shared_by_db_clones() {
    let db = Db::open(Path::new(":memory:")).await.unwrap();
    let clone = db.clone();
    let now = Instant::now();

    assert!(should_emit_slow_job_claim_warning(
        &db.slow_job_claim_warnings,
        "github_packages_webhook_sync_repo",
        SLOW_JOB_CLAIM_WARN_THRESHOLD,
        now,
    ));
    assert!(!should_emit_slow_job_claim_warning(
        &clone.slow_job_claim_warnings,
        "github_packages_webhook_sync_repo",
        SLOW_JOB_CLAIM_WARN_THRESHOLD,
        now + Duration::from_secs(1),
    ));
}

#[tokio::test]
async fn list_jobs_returns_the_latest_two_thousand_jobs() {
    let db = Db::open(Path::new(":memory:")).await.unwrap();

    for index in 0..=2_000 {
        db.insert_job(JobListItem {
            id: format!("job-{index:04}"),
            r#type: JobType::Update,
            scope: JobScope::Service,
            stack_id: Some("stack-test".to_string()),
            service_id: Some("service-test".to_string()),
            status: "success".to_string(),
            created_at: format!("2026-01-01T00:{:02}:{:02}Z", index / 60, index % 60),
            created_by: "test".to_string(),
            reason: "ui".to_string(),
            started_at: None,
            finished_at: None,
            allow_arch_mismatch: false,
            backup_mode: "inherit".to_string(),
            summary_json: serde_json::json!({}),
        })
        .await
        .unwrap();
    }

    let jobs = db.list_jobs().await.unwrap();

    assert_eq!(jobs.len(), 2_000);
    assert_eq!(jobs.first().map(|job| job.id.as_str()), Some("job-2000"));
    assert_eq!(jobs.last().map(|job| job.id.as_str()), Some("job-0001"));
    assert!(!jobs.iter().any(|job| job.id == "job-0000"));
}
#[tokio::test]
async fn progress_and_event_log_commit_together() {
    let db = Db::open(Path::new(":memory:")).await.unwrap();
    db.insert_job(job(
        "progress-job",
        JobType::Check,
        "running",
        "2026-01-01T00:00:00Z",
    ))
    .await
    .unwrap();

    let progress = serde_json::json!({"phase": "scan", "percent": 25});
    let event = serde_json::json!({"type": "job_progress", "percent": 25});
    db.set_job_progress_with_event(
        "progress-job",
        &progress,
        Some(("2026-01-01T00:01:00Z", &event)),
    )
    .await
    .unwrap();

    let summary_raw = db
        .call(|conn| {
            let raw: String = conn.query_row(
                "SELECT summary_json FROM jobs WHERE id = ?1",
                rusqlite::params!["progress-job"],
                |row| row.get(0),
            )?;
            Ok::<_, anyhow::Error>(raw)
        })
        .await
        .unwrap();
    let summary: serde_json::Value = serde_json::from_str(&summary_raw).unwrap();
    assert_eq!(summary["progress"]["percent"], 25);

    let logs = db.list_job_logs("progress-job").await.unwrap();
    assert_eq!(logs.len(), 1);
    assert_eq!(logs[0].level, "event");
    assert_eq!(logs[0].ts, "2026-01-01T00:01:00Z");
}

#[tokio::test]
async fn terminal_jobs_ignore_late_progress() {
    let db = Db::open(Path::new(":memory:")).await.unwrap();
    db.insert_job(job(
        "terminal-job",
        JobType::Check,
        "success",
        "2026-01-01T00:00:00Z",
    ))
    .await
    .unwrap();

    let progress = serde_json::json!({"phase": "late"});
    let event = serde_json::json!({"type": "job_progress", "phase": "late"});
    db.set_job_progress_with_event(
        "terminal-job",
        &progress,
        Some(("2026-01-01T00:01:00Z", &event)),
    )
    .await
    .unwrap();

    let summary_raw = db
        .call(|conn| {
            let raw: String = conn.query_row(
                "SELECT summary_json FROM jobs WHERE id = ?1",
                rusqlite::params!["terminal-job"],
                |row| row.get(0),
            )?;
            Ok::<_, anyhow::Error>(raw)
        })
        .await
        .unwrap();
    let summary: serde_json::Value = serde_json::from_str(&summary_raw).unwrap();
    assert!(summary.get("progress").is_none());
    assert!(db.list_job_logs("terminal-job").await.unwrap().is_empty());
}

#[tokio::test]
async fn active_jobs_are_detected_for_checkpoint_gating() {
    let db = Db::open(Path::new(":memory:")).await.unwrap();
    assert!(!db.has_active_jobs().await.unwrap());

    db.insert_job(job(
        "queued-job",
        JobType::Check,
        "queued",
        "2026-01-01T00:00:00Z",
    ))
    .await
    .unwrap();
    assert!(db.has_active_jobs().await.unwrap());
}

#[tokio::test]
async fn sqlite_write_pressure_pragmas_are_applied() {
    let unique = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let dir = std::env::temp_dir().join(format!("dockrev-pragmas-{}-{unique}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let db_path = dir.join("dockrev.sqlite3");
    let db = Db::open(&db_path).await.unwrap();
    let (journal_mode, synchronous, cache_size, mmap_size, journal_size_limit) = db
        .call(|conn| {
            let journal_mode: String =
                conn.query_row("PRAGMA journal_mode", [], |row| row.get(0))?;
            let synchronous: i64 = conn.query_row("PRAGMA synchronous", [], |row| row.get(0))?;
            let cache_size: i64 = conn.query_row("PRAGMA cache_size", [], |row| row.get(0))?;
            let mmap_size: i64 = conn.query_row("PRAGMA mmap_size", [], |row| row.get(0))?;
            let journal_size_limit: i64 =
                conn.query_row("PRAGMA journal_size_limit", [], |row| row.get(0))?;
            Ok::<_, anyhow::Error>((
                journal_mode,
                synchronous,
                cache_size,
                mmap_size,
                journal_size_limit,
            ))
        })
        .await
        .unwrap();

    assert_eq!(journal_mode, "wal");
    assert_eq!(synchronous, 1);
    assert_eq!(cache_size, -65536);
    assert_eq!(mmap_size, 268_435_456);
    assert_eq!(journal_size_limit, 67_108_864);

    drop(db);
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test]
async fn empty_queue_claim_returns_none() {
    let db = Db::open(Path::new(":memory:")).await.unwrap();
    let claimed = db
        .claim_next_queued_job_by_type(JobType::Check, "2026-01-01T00:00:00Z")
        .await
        .unwrap();

    assert!(claimed.is_none());
}
