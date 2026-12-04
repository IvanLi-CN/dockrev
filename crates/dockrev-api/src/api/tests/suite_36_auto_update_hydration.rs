struct HydrationProbeCleanup(Vec<std::path::PathBuf>);

impl Drop for HydrationProbeCleanup {
    fn drop(&mut self) {
        for path in &self.0 {
            let _ = std::fs::remove_file(path);
        }
    }
}

#[tokio::test]
async fn process_due_pending_skips_hydrated_candidates_and_recovers_missing_ones() {
    let db_path = format!(
        "/tmp/dockrev-auto-update-hydration-probe-{}.sqlite3",
        ulid::Ulid::new()
    );
    let metrics_path = std::path::PathBuf::from(&db_path).with_extension("metrics.sqlite3");
    let compose_path = format!(
        "/tmp/dockrev-auto-update-hydration-probe-{}.yml",
        ulid::Ulid::new()
    );
    let _cleanup = HydrationProbeCleanup(vec![
        std::path::PathBuf::from(&db_path),
        std::path::PathBuf::from(format!("{db_path}-wal")),
        std::path::PathBuf::from(format!("{db_path}-shm")),
        metrics_path.clone(),
        std::path::PathBuf::from(format!("{}-wal", metrics_path.display())),
        std::path::PathBuf::from(format!("{}-shm", metrics_path.display())),
        std::path::PathBuf::from(&compose_path),
    ]);
    let state = test_state(&db_path).await;
    let now = test_now_rfc3339();
    std::fs::write(
        &compose_path,
        r#"
services:
  web:
    image: ghcr.io/acme/web:latest
"#,
    )
    .unwrap();
    let stack_id = seed_stack_from_compose(&state, "demo", &compose_path).await;
    let current_digest = "sha256:0000000000000000000000000000000000000000000000000000000000000001";
    let candidate_digest = "sha256:0000000000000000000000000000000000000000000000000000000000000002";
    let recovered_digest = "sha256:0000000000000000000000000000000000000000000000000000000000000003";
    let orphan_digest = "sha256:0000000000000000000000000000000000000000000000000000000000000004";
    let service_id = set_single_service_check_result(
        &state,
        &stack_id,
        Some(current_digest),
        Some("latest"),
        Some(candidate_digest),
    )
    .await;
    let summary = json!({
        "newVersions": {
            "count": 1,
            "services": [{
                "stackId": stack_id,
                "serviceId": service_id,
                "serviceName": "web",
                "imageRef": "ghcr.io/acme/web",
                "currentTag": "latest",
                "currentDigest": current_digest,
                "currentDisplayTag": "1.0.0",
                "candidateTag": "1.1.0",
                "candidateDisplayTag": "1.1.0",
                "candidateDigest": candidate_digest
            }]
        }
    });
    insert_schedule_check_job(&state, "chk_hydration_probe", &now).await;
    crate::auto_update::handle_completed_check(
        &state,
        "chk_hydration_probe",
        "schedule",
        &now,
        &summary,
    )
    .await
    .unwrap();

    let probe = rusqlite::Connection::open(&db_path).unwrap();
    let candidate_count: i64 = probe
        .query_row(
            "SELECT COUNT(*) FROM auto_update_candidates WHERE service_id = ?1 AND candidate_digest = ?2",
            rusqlite::params![&service_id, candidate_digest],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(
        candidate_count, 1,
        "test setup must create exactly one candidate"
    );
    let inserted = probe
        .execute(
            "INSERT INTO service_new_version_discoveries (service_id, image_ref, source_job_id, discovered_at, current_digest, current_display_tag, current_tag, candidate_tag, candidate_digest, candidate_display_tag) VALUES (?1, 'ghcr.io/acme/web:latest', 'chk_hydration_probe', ?2, ?3, '1.0.0', 'latest', '1.1.0', ?4, '1.1.0')",
            rusqlite::params![service_id, now, current_digest, candidate_digest],
        )
        .unwrap();
    assert_eq!(inserted, 1, "test setup must insert one discovery row");
    let history_count: i64 = probe
        .query_row(
            "SELECT COUNT(*) FROM service_new_version_discoveries WHERE service_id = ?1 AND source_job_id = 'chk_hydration_probe'",
            rusqlite::params![&service_id],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(history_count, 1, "test setup must create one discovery row");
    probe
        .execute_batch(
            r#"
CREATE TABLE auto_update_candidate_write_probe (n INTEGER NOT NULL);
INSERT INTO auto_update_candidate_write_probe VALUES (0);
CREATE TRIGGER auto_update_candidate_update_probe
AFTER UPDATE ON auto_update_candidates
BEGIN
  UPDATE auto_update_candidate_write_probe SET n = n + 1;
END;
CREATE TRIGGER auto_update_candidate_insert_probe
AFTER INSERT ON auto_update_candidates
BEGIN
  UPDATE auto_update_candidate_write_probe SET n = n + 1;
END;
"#,
        )
        .unwrap();
    let superseded = probe
        .execute(
            "UPDATE auto_update_candidates SET status = 'superseded', reason = 'test', policy_status = 'skipped', policy_reason = 'test', updated_at = ?1 WHERE service_id = ?2 AND candidate_digest = ?3",
            rusqlite::params![now, service_id, candidate_digest],
        )
        .unwrap();
    assert_eq!(superseded, 1, "test setup must supersede the candidate");
    let (status, stored_digest): (String, String) = probe
        .query_row(
            "SELECT status, candidate_digest FROM auto_update_candidates WHERE service_id = ?1 AND candidate_digest = ?2",
            rusqlite::params![&service_id, candidate_digest],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .unwrap();
    assert_eq!(status, "superseded");
    assert_eq!(stored_digest, candidate_digest);
    probe
        .execute("UPDATE auto_update_candidate_write_probe SET n = 0", [])
        .unwrap();

    crate::auto_update::process_due_pending(&state, &now, 50)
        .await
        .unwrap();

    let writes: i64 = probe
        .query_row("SELECT n FROM auto_update_candidate_write_probe", [], |row| {
            row.get(0)
        })
        .unwrap();
    assert_eq!(
        writes, 0,
        "process_due_pending must not rewrite already-hydrated candidates on every tick"
    );
    let max_id: i64 = probe
        .query_row(
            "SELECT COALESCE(MAX(id), 0) FROM service_new_version_discoveries",
            [],
            |row| row.get(0),
        )
        .unwrap();
    let watermark: i64 = probe
        .query_row(
            "SELECT watermark FROM auto_update_hydration_state WHERE id = 1",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(
        watermark, max_id,
        "guard should advance the watermark when no missing candidate remains"
    );

    let invalid = probe
        .execute(
            "INSERT INTO service_new_version_discoveries (service_id, image_ref, source_job_id, discovered_at, current_digest, current_display_tag, current_tag, candidate_tag, candidate_digest, candidate_display_tag) VALUES (?1, 'ghcr.io/acme/web:latest', 'chk_hydration_probe', ?2, ?3, '1.0.0', 'latest', '1.1.0', 'sha256:abc', '1.1.0')",
            rusqlite::params![&service_id, now, current_digest],
        )
        .unwrap();
    assert_eq!(invalid, 1, "test setup must insert one invalid digest");
    let orphan = probe
        .execute(
            "INSERT INTO service_new_version_discoveries (service_id, image_ref, source_job_id, discovered_at, current_digest, current_display_tag, current_tag, candidate_tag, candidate_digest, candidate_display_tag) VALUES ('missing-service', 'ghcr.io/acme/web:latest', 'chk_hydration_probe', ?1, ?2, '1.0.0', 'latest', '1.1.0', ?3, '1.1.0')",
            rusqlite::params![now, current_digest, orphan_digest],
        )
        .unwrap();
    assert_eq!(orphan, 1, "test setup must insert one orphan discovery");
    probe
        .execute("UPDATE auto_update_candidate_write_probe SET n = 0", [])
        .unwrap();

    crate::auto_update::process_due_pending(&state, &now, 50)
        .await
        .unwrap();

    let writes_after_filtered: i64 = probe
        .query_row("SELECT n FROM auto_update_candidate_write_probe", [], |row| {
            row.get(0)
        })
        .unwrap();
    assert_eq!(
        writes_after_filtered, 0,
        "invalid and orphan discoveries must not trigger a full rewrite"
    );
    let max_id: i64 = probe
        .query_row(
            "SELECT COALESCE(MAX(id), 0) FROM service_new_version_discoveries",
            [],
            |row| row.get(0),
        )
        .unwrap();
    let watermark: i64 = probe
        .query_row(
            "SELECT watermark FROM auto_update_hydration_state WHERE id = 1",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(
        watermark, max_id,
        "invalid and orphan discoveries must not keep the watermark behind"
    );

    let recovered_inserted = probe
        .execute(
            "INSERT INTO service_new_version_discoveries (service_id, image_ref, source_job_id, discovered_at, current_digest, current_display_tag, current_tag, candidate_tag, candidate_digest, candidate_display_tag) VALUES (?1, 'ghcr.io/acme/web:latest', 'chk_hydration_probe', ?2, ?3, '1.0.0', 'latest', '1.2.0', ?4, '1.2.0')",
            rusqlite::params![&service_id, now, current_digest, recovered_digest],
        )
        .unwrap();
    assert_eq!(
        recovered_inserted, 1,
        "test setup must insert one recoverable discovery"
    );
    probe
        .execute("UPDATE auto_update_candidate_write_probe SET n = 0", [])
        .unwrap();

    crate::auto_update::process_due_pending(&state, &now, 50)
        .await
        .unwrap();

    let recovered: i64 = probe
        .query_row(
            "SELECT COUNT(*) FROM auto_update_candidates WHERE service_id = ?1 AND candidate_digest = ?2",
            rusqlite::params![&service_id, recovered_digest],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(recovered, 1, "missing candidate should be hydrated");
    let recovery_writes: i64 = probe
        .query_row("SELECT n FROM auto_update_candidate_write_probe", [], |row| {
            row.get(0)
        })
        .unwrap();
    assert!(
        recovery_writes > 0,
        "recovery hydration must write the missing candidate"
    );
    let max_id: i64 = probe
        .query_row(
            "SELECT COALESCE(MAX(id), 0) FROM service_new_version_discoveries",
            [],
            |row| row.get(0),
        )
        .unwrap();
    let watermark: i64 = probe
        .query_row(
            "SELECT watermark FROM auto_update_hydration_state WHERE id = 1",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(
        watermark, max_id,
        "hydration should advance the watermark after recovery"
    );
}
