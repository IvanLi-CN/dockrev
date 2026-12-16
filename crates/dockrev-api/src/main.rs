#![forbid(unsafe_code)]

mod api;
mod auth_session;
mod authz;
mod auto_update;
mod backup;
mod backup_helper;
mod backup_storage;
mod cleanup;
mod cleanup_scan_runs;
mod cleanup_snapshot_worker;
mod compose;
mod compose_capability;
mod compose_runner;
mod config;
mod cron_expr;
mod db;
mod deploy_check_refresh_worker;
mod discovery;
mod discovery_compose;
mod docker_engine;
mod docker_runner;
mod error;
mod ghcr_webhook_jobs;
mod github;
mod ids;
mod ignore;
mod job_live_logs;
mod job_progress;
mod lifecycle_observer;
mod managed_override;
mod management_events;
mod metrics_store;
mod models;
mod notify;
mod oidc;
mod operational_read_model;
mod preflight;
mod registry;
mod repo_link_backfill;
mod resource_usage;
mod rollback_evidence;
mod rollback_evidence_finalize;
mod runner;
mod runtime_scan;
mod schedules;
mod service_check;
mod service_logs;
mod snapshot_worker;
mod state;
mod ui;
mod update_stop;
mod updater;
mod worker_poll;

use anyhow::Context as _;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

async fn recover_managed_override_transactions(state: &std::sync::Arc<state::AppState>) {
    let _operation_guard = managed_override::operation_lock().await;
    let stack_items = match state
        .db
        .list_stacks_with_state(db::ArchivedFilter::Include, db::StackStateFilter::All)
        .await
    {
        Ok(stack_items) => stack_items,
        Err(error) => {
            tracing::error!(error = %error, "failed to list stacks for managed override recovery");
            return;
        }
    };
    for stack_item in stack_items {
        let path = managed_override::managed_override_path(
            &state.config.managed_override_dir,
            &stack_item.id,
        );
        let pending_is_applied = match managed_override::pending_snapshot_is_applied(&path) {
            Ok(pending_is_applied) => pending_is_applied,
            Err(error) => {
                tracing::error!(
                    stack_id = %stack_item.id,
                    path = %path.display(),
                    error = %error,
                    "failed to inspect managed override transaction"
                );
                continue;
            }
        };
        if pending_is_applied {
            if !path.is_file() {
                tracing::error!(
                    stack_id = %stack_item.id,
                    path = %path.display(),
                    "applied managed override transaction has no active override; deferring recovery"
                );
                continue;
            }
            if let Err(error) = managed_override::discard_snapshot(&path) {
                tracing::error!(
                    stack_id = %stack_item.id,
                    path = %path.display(),
                    error = %error,
                    "failed to finalize managed override transaction"
                );
            }
            continue;
        }
        if !managed_override::has_pending_snapshot(&path) {
            continue;
        }
        let Some(stack) = (match state.db.get_stack(&stack_item.id).await {
            Ok(stack) => stack,
            Err(error) => {
                tracing::error!(
                    stack_id = %stack_item.id,
                    error = %error,
                    "failed to load stack for managed override recovery"
                );
                continue;
            }
        }) else {
            tracing::error!(stack_id = %stack_item.id, "pending managed override stack not found");
            continue;
        };
        let mut services = match managed_override::pending_snapshot_services(&path) {
            Ok(services) => services,
            Err(error) => {
                tracing::error!(
                    stack_id = %stack_item.id,
                    path = %path.display(),
                    error = %error,
                    "failed to read managed override recovery services"
                );
                continue;
            }
        };
        if managed_override::pending_snapshot_is_legacy(&path).unwrap_or(false) {
            match backup::retain_running_services(
                &*state.runner,
                &state.config.compose_bin,
                state.config.docker_config_path.as_deref(),
                &stack,
                &services,
            )
            .await
            {
                Ok(running_services) => services = running_services,
                Err(error) => {
                    tracing::error!(
                        stack_id = %stack.id,
                        path = %path.display(),
                        error = %error,
                        "failed to inspect legacy managed override services; deferring recovery"
                    );
                    continue;
                }
            }
        }
        if let Err(error) = backup::restore_services_after_failed_apply_unlocked(
            &*state.runner,
            &state.config.compose_bin,
            state.config.docker_config_path.as_deref(),
            &stack,
            &state.config.managed_override_dir,
            &services,
        )
        .await
        {
            tracing::error!(
                stack_id = %stack_item.id,
                path = %path.display(),
                error = %error,
                "failed to recover managed override transaction"
            );
        }
    }
}

fn spawn_sqlite_maintenance(state: std::sync::Arc<state::AppState>) {
    tokio::spawn(async move {
        let mut ticker = tokio::time::interval(std::time::Duration::from_secs(6 * 60 * 60));
        ticker.tick().await;
        loop {
            ticker.tick().await;
            if let Err(error) = run_sqlite_maintenance(&state).await {
                tracing::warn!(error = %error, "sqlite maintenance tick failed");
            }
        }
    });
}

async fn run_sqlite_maintenance(state: &state::AppState) -> anyhow::Result<()> {
    state.db.optimize().await?;
    if state.db.has_active_jobs().await? {
        return Ok(());
    }
    state.db.wal_checkpoint_truncate().await?;
    Ok(())
}

fn spawn_managed_override_recovery(state: std::sync::Arc<state::AppState>) {
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(std::time::Duration::from_secs(30));
        interval.tick().await;
        loop {
            interval.tick().await;
            recover_managed_override_transactions(&state).await;
        }
    });
}

fn now_rfc3339() -> anyhow::Result<String> {
    Ok(time::OffsetDateTime::now_utc().format(&time::format_description::well_known::Rfc3339)?)
}

async fn shutdown_signal() {
    #[cfg(unix)]
    async fn wait_signal() {
        use tokio::signal::unix::{SignalKind, signal};
        let mut term = match signal(SignalKind::terminate()) {
            Ok(s) => s,
            Err(_) => {
                let _ = tokio::signal::ctrl_c().await;
                return;
            }
        };
        tokio::select! {
            _ = tokio::signal::ctrl_c() => {}
            _ = term.recv() => {}
        }
    }

    #[cfg(not(unix))]
    async fn wait_signal() {
        let _ = tokio::signal::ctrl_c().await;
    }

    wait_signal().await;
    // Keep running jobs intact. The next process must see their checkpoints so startup recovery
    // can cancel stop-mode helpers, remove partial artifacts, and restore prior service state.
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    if backup_helper::maybe_run_from_args().await? {
        return Ok(());
    }
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "dockrev=info,dockrev_api=info".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    let config = config::Config::from_env()?;
    let bind = config.http_addr.clone();
    let db = db::Db::open(&config.db_path).await?;
    let metrics = metrics_store::MetricsStore::open(&config.metrics_db_path).await?;
    let active_service_ids = db.list_active_service_ids_for_metrics().await?;
    metrics
        .migrate_from_legacy_with_active_services(&db, &active_service_ids)
        .await?;
    let operational_reads =
        operational_read_model::OperationalReadModel::open(&config.db_path).await?;
    let registry = std::sync::Arc::new(registry::HttpRegistryClient::new(
        config.docker_config_path.as_deref(),
        registry::HttpRegistryClientOptions {
            per_host_concurrency: config.registry_per_host_concurrency,
            retry_max_attempts: config.registry_retry_max_attempts,
            retry_base_ms: config.registry_retry_base_ms,
            retry_max_ms: config.registry_retry_max_ms,
            rate_limit_cooldown_seconds: config.registry_rate_limit_cooldown_seconds,
        },
    )?);
    let runner = std::sync::Arc::new(runner::TokioCommandRunner);
    let docker_engine = docker_engine::DockerEngineClient::from_env()?;
    let resource_sampling =
        resource_usage::ResourceSamplingCoordinator::with_docker_engine(docker_engine.clone());
    let resource_hub = std::sync::Arc::new(resource_usage::RealtimeSamplerHub::with_coordinator(
        db.clone(),
        resource_sampling.clone(),
    ));
    let service_log_hub =
        std::sync::Arc::new(service_logs::ServiceLogHub::new(db.clone(), runner.clone()));
    let snapshot_worker = std::sync::Arc::new(snapshot_worker::SnapshotWorker::new(
        db.clone(),
        registry.clone(),
    ));
    let cleanup_snapshot_worker = std::sync::Arc::new(
        cleanup_snapshot_worker::CleanupSnapshotWorker::new(db.clone(), runner.clone())
            .with_docker_engine(docker_engine),
    );
    let cleanup_scan_runs = std::sync::Arc::new(cleanup_scan_runs::CleanupScanRunHub::new());
    let deploy_check_refresh_worker =
        std::sync::Arc::new(deploy_check_refresh_worker::DeployCheckRefreshWorker::new(
            db.clone(),
            runner.clone(),
            config.clone(),
        ));
    tracing::info!(
        scheme = config.auth_scheme.as_str(),
        issuer = config
            .auth_oidc
            .as_ref()
            .map(|oidc| oidc.issuer.as_str())
            .unwrap_or_default(),
        "authentication scheme"
    );
    let oidc = config
        .auth_oidc
        .as_ref()
        .map(|oidc_config| oidc::OidcProvider::new(oidc_config.clone()).map(std::sync::Arc::new))
        .transpose()?;
    let state = state::AppState::new(
        config,
        db,
        metrics,
        operational_reads,
        registry,
        runner,
        snapshot_worker,
        cleanup_snapshot_worker,
        cleanup_scan_runs,
        deploy_check_refresh_worker,
        resource_hub,
        service_log_hub,
        oidc,
    );

    // Restore managed override transactions before examining incomplete jobs. An
    // interrupted mutation may still own an odd service generation, and generic
    // recovery must not terminate it before its filesystem/runtime state is restored.
    recover_managed_override_transactions(&state).await;

    // Recover orphaned/incomplete jobs created by a previous process instance.
    // This covers cases where the container was killed or the process panicked mid-job.
    let now = now_rfc3339()?;
    // A prior process can exit after claiming a backup snapshot but before restoring services.
    state
        .db
        .reset_update_stop_recovery_claims_for_startup(&now)
        .await?;
    // Complete recovery before any listener or background producer can create a new update job.
    // Startup recovery owns the persisted snapshot/fence, while a live worker owns its own run.
    api::recover_interrupted_update_backups(state.clone()).await;
    api::recover_unapplied_update_stop_requests(state.clone()).await;
    api::recover_fenced_update_jobs(state.clone()).await;
    let recovered = state
        .db
        .recover_incomplete_jobs(&now, "server_restart")
        .await?;
    if !recovered.is_empty() {
        tracing::warn!(
            count = recovered.len(),
            "recovered incomplete jobs on startup"
        );
        backup::recover_interrupted_backups(state.as_ref(), &recovered).await?;
        state
            .db
            .reopen_auto_update_pending_for_recovered_jobs(&recovered, &now)
            .await?;
    }
    let notification_replay_guard = std::sync::Arc::new(tokio::sync::Mutex::new(()));
    let startup_replay_state = state.clone();
    let startup_replay_now = now.clone();
    let startup_replay_guard = notification_replay_guard.clone();
    tokio::spawn(async move {
        let replay = async {
            let _guard = startup_replay_guard.lock().await;
            api::replay_pending_check_notifications(&startup_replay_state).await;
            notify::replay_pending_ghcr_webhook_anomalies(
                &startup_replay_state,
                &startup_replay_now,
            )
            .await
        };
        if let Err(err) = tokio::time::timeout(std::time::Duration::from_secs(240), replay)
            .await
            .context("startup notification replay timed out")
            .and_then(|result| result)
        {
            tracing::warn!(error = %err, "failed to replay startup notifications");
        }
    });
    let notification_replay_state = state.clone();
    let notification_replay_guard = notification_replay_guard.clone();
    tokio::spawn(async move {
        loop {
            tokio::time::sleep(std::time::Duration::from_secs(60)).await;
            let replay_now = time::OffsetDateTime::now_utc()
                .format(&time::format_description::well_known::Rfc3339)
                .unwrap_or_else(|_| "1970-01-01T00:00:00Z".to_string());
            let replay = async {
                let _guard = notification_replay_guard.lock().await;
                api::replay_pending_check_notifications(&notification_replay_state).await;
                notify::replay_pending_ghcr_webhook_anomalies(
                    &notification_replay_state,
                    &replay_now,
                )
                .await
            };
            if let Err(err) = tokio::time::timeout(std::time::Duration::from_secs(240), replay)
                .await
                .context("periodic notification replay timed out")
                .and_then(|result| result)
            {
                tracing::warn!(error = %err, "failed to replay periodic notifications");
            }
        }
    });
    let host_platform = registry::host_platform_override(state.config.host_platform.as_deref())
        .unwrap_or_else(|| "linux/amd64".to_string());
    state.snapshot_worker.spawn_startup_warmup(&host_platform);
    state.snapshot_worker.spawn_periodic_refresh(&host_platform);
    state.snapshot_worker.spawn_gc_task();

    backup::spawn_cleanup_task(state.clone());
    spawn_sqlite_maintenance(state.clone());
    if let Err(err) = discovery::run_scan(state.as_ref()).await {
        // A failed Docker enumeration must leave discovery state untouched. The
        // periodic task below will retry without turning a transient failure into
        // an archive operation.
        tracing::warn!(error = %err, "startup discovery scan failed");
    }
    // Discovery has returned (successfully or with a bounded startup error), so
    // the self-check lifecycle can begin without delaying HTTP readiness.
    state.deploy_check_refresh_worker.spawn_after_startup();
    discovery::spawn_task(state.clone());
    runtime_scan::spawn_task(state.clone());
    ghcr_webhook_jobs::spawn_tasks(state.clone());
    repo_link_backfill::spawn_tasks(state.clone());
    schedules::spawn_tasks(state.clone());
    auto_update::spawn_tasks(state.clone());
    resource_usage::spawn_history_sampler(
        state.db.clone(),
        state.metrics.clone(),
        resource_sampling,
        state.config.db_path.clone(),
    );
    if let Err(err) = repo_link_backfill::enqueue_startup_backfill_if_needed(state.as_ref()).await {
        tracing::warn!(error = %err, "failed to enqueue startup repo link backfill");
    }
    let app = api::router(state.clone());

    let listener = tokio::net::TcpListener::bind(&bind).await?;
    tracing::info!(bind = %bind, "dockrev api listening");

    rollback_evidence::spawn_startup_interrupted_evidence_recovery(
        state.db.clone(),
        state.config.db_path.clone(),
    );
    spawn_managed_override_recovery(state.clone());

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await?;
    Ok(())
}
