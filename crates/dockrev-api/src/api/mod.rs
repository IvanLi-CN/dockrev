pub mod types;

#[cfg(test)]
mod tests;

use std::{
    convert::Infallible,
    str::FromStr,
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
    time::Duration,
};

use anyhow::Context as _;
use axum::{
    Json, Router,
    body::Bytes,
    extract::{Path, Query, State},
    http::{HeaderMap, HeaderName, HeaderValue, StatusCode, header},
    response::sse::{Event, KeepAlive, Sse},
    response::{IntoResponse, Response},
    routing::{get, post, put},
};
use base64::Engine as _;
use cron::Schedule;
use serde::{Deserialize, Serialize};
use serde_json::json;
use tokio::sync::broadcast;
use tokio::task::JoinSet;
use url::Url;

use crate::github;
use crate::{
    auth_session,
    authz::{self, AuthzConclusion, AuthzFailure, AuthzMatchKind, IdentityAssertion, RequestAuth},
    backup,
    config::AuthScheme,
    db::GitHubPackagesWebhookDeliveryRecordInput,
    deploy_check_refresh_worker, discovery,
    error::ApiError,
    ghcr_webhook_jobs, ids, ignore,
    management_events::ManagementEventReplay,
    notify, registry, resource_usage, runtime_scan, snapshot_worker,
    state::AppState,
    ui, updater,
};
use types::*;

mod auth_routes;
mod cleanup_routes;
mod discovery_routes;
mod github_packages;
mod homepage_icons;
mod ignore_rules;
mod jobs;
mod notifications;
mod operations;
pub(crate) mod public_navigation;
pub(crate) mod services;
mod stack_record_deletion;
mod stack_resource_usage;
mod stacks;
mod webhooks;

pub(crate) use operations::replay_pending_check_notifications;

use cleanup_routes::*;
use discovery_routes::*;
use github_packages::*;
use homepage_icons::*;
use ignore_rules::*;
use jobs::*;
use notifications::*;
pub(crate) use operations::LifecycleSnapshotCoordinator;
use operations::*;
pub(crate) use operations::{
    complete_check_job, enqueue_update_job, enqueue_update_job_deferred,
    normalize_digest_for_compare, recover_fenced_update_jobs, recover_interrupted_update_backups,
    recover_unapplied_update_stop_requests, run_update_job, summary_emits_new_version_notification,
    summary_matched_service_ids,
};
use public_navigation::*;
use services::*;
use stack_record_deletion::*;
use stack_resource_usage::*;
pub(crate) use stacks::needs_version_inference_for_tags;
use stacks::*;
use webhooks::*;

pub(crate) const EDGE_PROXY_SAFE_SSE_HEARTBEAT_SECONDS: u64 = 5;

pub(crate) fn edge_proxy_safe_keepalive() -> KeepAlive {
    KeepAlive::new()
        .interval(Duration::from_secs(EDGE_PROXY_SAFE_SSE_HEARTBEAT_SECONDS))
        .text("keep-alive")
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ManagementEventsQuery {
    after_id: Option<String>,
}

async fn management_events(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<ManagementEventsQuery>,
) -> Result<impl IntoResponse, ApiError> {
    let _user = require_user(&state, &headers).await?;
    let last_event_id = headers
        .get("last-event-id")
        .and_then(|value| value.to_str().ok())
        .map(ToOwned::to_owned)
        .or(query.after_id)
        .filter(|value| !value.is_empty());
    let hub = state.management_events.clone();
    let connection = hub.register_connection(last_event_id.is_some());
    let stream = async_stream::stream! {
        let _connection = connection;
        yield Ok::<_, std::convert::Infallible>(Event::default().comment("keep-alive"));
        yield Ok::<_, std::convert::Infallible>(Event::default()
            .event("management_heartbeat")
            .data(serde_json::json!({
                "type": "management_heartbeat",
                "generation": hub.generation(),
            }).to_string()));
        let mut heartbeat = tokio::time::interval(Duration::from_secs(EDGE_PROXY_SAFE_SSE_HEARTBEAT_SECONDS));
        heartbeat.tick().await;
        let mut cursor = last_event_id;
        loop {
            let notified = hub.notified();
            tokio::pin!(notified);
            notified.as_mut().enable();
            match hub.replay_after(cursor.as_deref()).await {
                ManagementEventReplay::Events { cursor: next, events } => {
                    cursor = Some(format!("{}:{next}", hub.generation()));
                    for record in events {
                        match serde_json::to_string(&record.event) {
                            Ok(data) => yield Ok::<_, std::convert::Infallible>(Event::default().id(record.cursor).event("management").data(data)),
                            Err(error) => {
                                hub.record_publish_failure();
                                tracing::warn!(error = %error, "failed to serialize management event");
                            }
                        }
                    }
                }
                ManagementEventReplay::ResyncRequired { cursor: next, reason } => {
                    let event_id = format!("{}:{next}", hub.generation());
                    cursor = Some(event_id.clone());
                    yield Ok::<_, std::convert::Infallible>(Event::default()
                        .id(event_id)
                        .event("resync_required")
                        .data(serde_json::json!({
                            "type": "resync_required",
                            "domain": "management",
                            "reason": reason,
                            "generation": hub.generation(),
                        }).to_string()));
                }
            }
            tokio::select! {
                _ = notified => {}
                _ = heartbeat.tick() => {
                    yield Ok::<_, std::convert::Infallible>(Event::default()
                        .event("management_heartbeat")
                        .data(serde_json::json!({
                            "type": "management_heartbeat",
                            "generation": hub.generation(),
                        }).to_string()));
                }
            }
        }
    };
    let mut response_headers = HeaderMap::new();
    response_headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-cache"));
    response_headers.insert(
        HeaderName::from_static("x-accel-buffering"),
        HeaderValue::from_static("no"),
    );
    Ok((
        response_headers,
        Sse::new(stream).keep_alive(edge_proxy_safe_keepalive()),
    ))
}

async fn management_events_status(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<crate::management_events::ManagementEventMetrics>, ApiError> {
    let _user = require_user(&state, &headers).await?;
    Ok(Json(state.management_events.metrics().await))
}

/// Login routes exist only where a login can happen. Forward Auth and public mode have none.
fn auth_router(scheme: AuthScheme) -> Router<Arc<AppState>> {
    if scheme != AuthScheme::Oidc {
        return Router::new();
    }
    Router::new()
        .route(authz::LOGIN_PATH, get(auth_routes::login))
        .route(auth_routes::CALLBACK_PATH, get(auth_routes::callback))
        .route(authz::LOGOUT_PATH, post(auth_routes::logout))
}

pub fn router(state: Arc<AppState>) -> Router {
    Router::<Arc<AppState>>::new()
        .merge(auth_router(state.config.auth_scheme))
        .route("/api/health", get(health))
        .route("/api/version", get(version))
        .route("/api/events", get(management_events))
        .route("/api/events/status", get(management_events_status))
        .route("/api/public/navigation", get(get_public_navigation))
        .route(
            "/api/homepage-icons/{provider}/{*path}",
            get(proxy_homepage_icon),
        )
        .route(
            "/api/stacks",
            get(list_stacks).post(register_stack_disabled),
        )
        .route(
            "/api/stacks/{stack_id}",
            get(get_stack).delete(delete_stack_record),
        )
        .route(
            "/api/stacks/{stack_id}/record-deletion-preview",
            get(get_stack_record_deletion_preview),
        )
        .route(
            "/api/stacks/{stack_id}/settings",
            get(get_stack_settings).put(put_stack_settings),
        )
        .route(
            "/api/stacks/{stack_id}/resource-usage/history",
            get(get_stack_resource_usage_history),
        )
        .route(
            "/api/stacks/{stack_id}/resource-usage/events",
            get(stack_resource_usage_events),
        )
        .route("/api/stacks/{stack_id}/archive", post(archive_stack))
        .route("/api/stacks/{stack_id}/restore", post(restore_stack))
        .route("/api/services/{service_id}/archive", post(archive_service))
        .route("/api/services/{service_id}/restore", post(restore_service))
        .route(
            "/api/services/{service_id}/digest-tags",
            get(list_service_digest_tags),
        )
        .route(
            "/api/services/{service_id}/digest-tags-snapshot",
            get(get_service_digest_tags_snapshot),
        )
        .route(
            "/api/services/{service_id}/resource-usage/history",
            get(get_service_resource_usage_history),
        )
        .route(
            "/api/services/{service_id}/logs",
            get(get_service_logs_snapshot),
        )
        .route(
            "/api/services/{service_id}/logs/events",
            get(service_logs_events),
        )
        .route(
            "/api/services/{service_id}/lifecycle-events",
            get(get_service_lifecycle_snapshot),
        )
        .route(
            "/api/services/{service_id}/lifecycle-events/events",
            get(service_lifecycle_events),
        )
        .route(
            "/api/services/resource-usage/overview",
            get(get_service_resource_usage_overview),
        )
        .route("/api/homepage/nav", get(get_homepage_nav))
        .route(
            "/api/services/{service_id}/resource-usage/events",
            get(service_resource_usage_events),
        )
        .route(
            "/api/services/{service_id}/version-inference/refresh",
            post(trigger_service_version_inference_refresh),
        )
        .route(
            "/api/services/{service_id}/repo-link/infer",
            post(infer_service_repo_link),
        )
        .route(
            "/api/services/{service_id}/tag-suggestions",
            get(list_service_tag_suggestions),
        )
        .route(
            "/api/services/{service_id}/compose-tag",
            put(put_service_compose_tag),
        )
        .route(
            "/api/services/{service_id}/new-version-discovery-timeline",
            get(get_service_new_version_discovery_timeline),
        )
        .route(
            "/api/services/{service_id}/github-releases",
            get(list_service_github_releases),
        )
        .route(
            "/api/services/{service_id}/release-notes",
            get(list_service_release_notes),
        )
        .route(
            "/api/services/{service_id}/release-notes/locate",
            get(locate_service_release_notes),
        )
        .route(
            "/api/services/{service_id}/rollback-target",
            get(get_service_rollback_target),
        )
        .route(
            "/api/services/{service_id}/version-update-observations",
            get(get_service_version_tag_observations),
        )
        .route(
            "/api/services/{service_id}/version-update/preview",
            post(preview_service_version_update),
        )
        .route(
            "/api/services/{service_id}/version-update",
            post(trigger_service_version_update),
        )
        .route(
            "/api/services/{service_id}/rollback",
            post(trigger_service_rollback),
        )
        .route(
            "/api/services/{service_id}/lifecycle-status",
            get(get_service_lifecycle_status),
        )
        .route(
            "/api/services/{service_id}/lifecycle",
            post(trigger_service_lifecycle),
        )
        .route(
            "/api/stacks/{stack_id}/lifecycle-status",
            get(get_stack_lifecycle_status),
        )
        .route(
            "/api/stacks/{stack_id}/lifecycle",
            post(trigger_stack_lifecycle),
        )
        .route(
            "/api/version-inference/overview",
            get(get_version_inference_overview),
        )
        .route(
            "/api/version-inference/events",
            get(version_inference_events),
        )
        .route("/api/discovery/scan", post(trigger_discovery_scan))
        .route(
            "/api/stacks/{stack_id}/managed-override/reconcile",
            post(trigger_managed_override_reconcile),
        )
        .route("/api/cleanups/scan", post(scan_cleanups))
        .route("/api/cleanups/scan-runs", post(start_cleanup_scan_run))
        .route(
            "/api/cleanups/scan-runs/{scan_id}/events",
            get(cleanup_scan_run_events),
        )
        .route("/api/cleanups/apply", post(apply_cleanups))
        .route("/api/discovery/projects", get(list_discovery_projects))
        .route(
            "/api/discovery/projects/{project}/archive",
            post(archive_discovery_project),
        )
        .route(
            "/api/discovery/projects/{project}/restore",
            post(restore_discovery_project),
        )
        .route("/api/checks", post(trigger_check))
        .route("/api/runtime-scans", post(trigger_runtime_scan))
        .route("/api/updates", post(trigger_update))
        .route("/api/jobs", get(list_jobs))
        .route("/api/jobs/events", get(jobs_events))
        .route("/api/jobs/{job_id}", get(get_job))
        .route(
            "/api/jobs/{job_id}/rollback-evidence",
            get(download_rollback_evidence),
        )
        .route("/api/jobs/{job_id}/stop", post(stop_job))
        .route("/api/jobs/{job_id}/events", get(job_events))
        .route(
            "/api/ignores",
            get(list_ignores).post(create_ignore).delete(delete_ignore),
        )
        .route(
            "/api/services/{service_id}/settings",
            get(get_service_settings).put(put_service_settings),
        )
        .route(
            "/api/services/{service_id}/backup-targets",
            get(get_service_backup_targets).put(put_service_backup_targets),
        )
        .route(
            "/api/services/{service_id}/backup-records",
            get(get_service_backup_records),
        )
        .route(
            "/api/notifications",
            get(get_notifications).put(put_notifications),
        )
        .route("/api/notifications/inbox", get(get_notification_inbox))
        .route(
            "/api/notifications/unread-count",
            get(get_notification_unread_count),
        )
        .route(
            "/api/notifications/{notification_id}/read",
            post(mark_notification_read),
        )
        .route(
            "/api/notifications/read-all",
            post(mark_all_notifications_read),
        )
        .route("/api/notifications/test", post(test_notifications))
        .route(
            "/api/github-packages/settings",
            get(get_github_packages_settings).put(put_github_packages_settings),
        )
        .route(
            "/api/github-packages/repos",
            get(list_github_packages_repos),
        )
        .route(
            "/api/github-packages/repos/selected",
            post(set_github_packages_repo_selected),
        )
        .route(
            "/api/github-packages/repos/delete",
            post(delete_github_packages_repo),
        )
        .route(
            "/api/github-packages/repos/bulk-selected",
            post(bulk_set_github_packages_repos_selected),
        )
        .route(
            "/api/github-packages/targets/add",
            post(add_github_packages_target),
        )
        .route(
            "/api/github-packages/targets/remove",
            post(remove_github_packages_target),
        )
        .route(
            "/api/github-packages/resolve",
            post(resolve_github_packages_target),
        )
        .route(
            "/api/github-packages/webhook/overview",
            get(get_github_packages_webhook_overview),
        )
        .route(
            "/api/github-packages/webhook/sync-all",
            post(trigger_github_packages_webhook_sync_all),
        )
        .route(
            "/api/github-packages/webhook/sync-repo",
            post(trigger_github_packages_webhook_sync_repo),
        )
        .route(
            "/api/github-packages/webhook/deliveries",
            get(list_github_packages_webhook_deliveries),
        )
        .route(
            "/api/github-packages/webhook/deliveries/events",
            get(github_packages_webhook_delivery_events),
        )
        .route(
            "/api/github-packages/sync",
            post(sync_github_packages_webhooks),
        )
        .route(
            "/api/web-push/subscriptions",
            post(create_web_push_subscription).delete(delete_web_push_subscription),
        )
        .route("/api/webhooks/trigger", post(webhook_trigger))
        .route(
            "/api/webhooks/github-packages",
            post(github_packages_webhook),
        )
        .route("/api/settings", get(get_settings).put(put_settings))
        .route("/api/deploy-check/report", get(get_deploy_check_report))
        .route(
            "/api/deploy-check/report/refresh",
            post(post_deploy_check_report_refresh),
        )
        .route(
            "/api/deploy-welcome",
            get(get_deploy_welcome).put(put_deploy_welcome),
        )
        .merge(ui::router())
        .with_state(state)
}

async fn health() -> &'static str {
    "ok"
}

#[derive(Serialize)]
struct VersionResponse {
    version: String,
}

async fn version(State(state): State<Arc<AppState>>) -> Json<VersionResponse> {
    Json(VersionResponse {
        version: state.config.app_effective_version.clone(),
    })
}

pub(crate) async fn run_check_for_job(
    state: &Arc<AppState>,
    job_id: &str,
    scope: &JobScope,
    stack_id: Option<&str>,
    service_id: Option<&str>,
    host_platform: &str,
    now: &str,
) -> Result<serde_json::Value, ApiError> {
    operations::run_check_for_job(
        state,
        job_id,
        scope,
        stack_id,
        service_id,
        host_platform,
        now,
    )
    .await
}
fn mask_if_some(input: &Option<String>) -> Option<String> {
    input.as_ref().map(|_| "******".to_string())
}

fn normalize_public_base_url(input: &str) -> anyhow::Result<String> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err(anyhow::anyhow!("instance.publicBaseUrl must not be empty"));
    }

    let mut url = Url::parse(trimmed).context("instance.publicBaseUrl is not a valid URL")?;
    match url.scheme() {
        "http" | "https" => {}
        _ => {
            return Err(anyhow::anyhow!(
                "instance.publicBaseUrl must start with http:// or https://"
            ));
        }
    }
    if url.host_str().is_none() {
        return Err(anyhow::anyhow!("instance.publicBaseUrl must be absolute"));
    }
    if url.query().is_some() || url.fragment().is_some() {
        return Err(anyhow::anyhow!(
            "instance.publicBaseUrl must not include query or fragment"
        ));
    }

    // Ensure the base behaves like a directory for URL join.
    let mut path = url.path().to_string();
    if !path.ends_with('/') {
        path.push('/');
        url.set_path(&path);
    }

    Ok(url.to_string())
}

fn normalize_octo_rill_api_base_url(input: &str) -> anyhow::Result<String> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err(anyhow::anyhow!(
            "releaseNotes.octoRill.apiBaseUrl must not be empty"
        ));
    }

    let mut url =
        Url::parse(trimmed).context("releaseNotes.octoRill.apiBaseUrl is not a valid URL")?;
    match url.scheme() {
        "http" | "https" => {}
        _ => {
            return Err(anyhow::anyhow!(
                "releaseNotes.octoRill.apiBaseUrl must start with http:// or https://"
            ));
        }
    }
    if url.host_str().is_none() {
        return Err(anyhow::anyhow!(
            "releaseNotes.octoRill.apiBaseUrl must be absolute"
        ));
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err(anyhow::anyhow!(
            "releaseNotes.octoRill.apiBaseUrl must not include credentials"
        ));
    }
    if url.query().is_some() || url.fragment().is_some() {
        return Err(anyhow::anyhow!(
            "releaseNotes.octoRill.apiBaseUrl must not include query or fragment"
        ));
    }
    let normalized_path = url.path().trim_end_matches('/').to_string();
    url.set_path(&normalized_path);
    Ok(url.to_string())
}

fn gen_webhook_secret() -> anyhow::Result<String> {
    let rng = ring::rand::SystemRandom::new();
    let mut buf = [0u8; 32];
    ring::rand::SecureRandom::fill(&rng, &mut buf)
        .map_err(|_| anyhow::anyhow!("failed to generate webhook secret"))?;
    Ok(base64::engine::general_purpose::STANDARD_NO_PAD.encode(buf))
}

fn normalize_github_repo_selection(
    repos: Vec<GitHubPackagesRepoSelection>,
) -> anyhow::Result<Vec<(String, String, bool)>> {
    use std::collections::BTreeMap;

    let mut merged: BTreeMap<(String, String), bool> = BTreeMap::new();
    for r in repos {
        let full = r.full_name.trim();
        if full.is_empty() {
            continue;
        }
        let mut parts = full.split('/');
        let owner = parts.next().unwrap_or_default().trim();
        let repo = parts.next().unwrap_or_default().trim();
        if owner.is_empty() || repo.is_empty() || parts.next().is_some() {
            return Err(anyhow::anyhow!("invalid repo fullName: {full}"));
        }
        merged
            .entry((owner.to_string(), repo.to_string()))
            .and_modify(|v| *v = *v || r.selected)
            .or_insert(r.selected);
    }
    Ok(merged
        .into_iter()
        .map(|((o, r), selected)| (o, r, selected))
        .collect())
}
async fn get_settings(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<SettingsResponse>, ApiError> {
    let auth = require_user(&state, &headers).await?;

    let backup_settings = state.db.get_backup_settings().await.map_err(map_internal)?;
    let logical_backup_root =
        crate::backup_storage::logical_backup_root(&state.config.db_path).map_err(map_internal)?;
    let storage =
        match crate::backup_storage::resolve_backup_storage(&*state.runner, &state.config.db_path)
            .await
        {
            Ok(storage) => storage.info(),
            Err(error) => crate::backup_storage::BackupStorageInfo {
                mode: if std::path::Path::new("/.dockerenv").exists() {
                    "docker_unresolved".to_string()
                } else {
                    "local_unresolved".to_string()
                },
                logical_path: logical_backup_root.to_string_lossy().to_string(),
                resolved_location: String::new(),
                writable: false,
                diagnostic: Some(error.to_string()),
            },
        };
    let backup = BackupSettingsResponse {
        enabled: backup_settings.enabled,
        require_success: backup_settings.require_success,
        base_dir: logical_backup_root.to_string_lossy().to_string(),
        skip_targets_over_bytes: backup_settings.skip_targets_over_bytes,
        storage,
    };
    let resource_monitor = state
        .db
        .get_resource_monitor_settings()
        .await
        .map_err(map_internal)?;
    let schedules = state
        .db
        .get_schedule_settings()
        .await
        .map_err(map_internal)?;
    let release_notes = state
        .db
        .get_release_notes_settings()
        .await
        .map_err(map_internal)?;
    let public_base_url = state
        .db
        .get_instance_public_base_url()
        .await
        .map_err(map_internal)?;
    let auth_view = authz::config_view(&state.config);
    Ok(Json(SettingsResponse {
        backup,
        resource_monitor,
        schedules,
        release_notes: release_notes.into(),
        auth: AuthSettings {
            scheme: auth_view.scheme.to_string(),
            forward_header_name: auth_view.forward_header_name,
            group_header_name: auth_view.group_header_name,
            allow_anonymous_in_dev: auth_view.allow_anonymous_in_dev,
            authorization_mode: auth_view.authorization_mode.to_string(),
            allowed_user_masked: auth_view.allowed_user_masked,
            allowed_group_masked: auth_view.allowed_group_masked,
            current_user: auth.user.clone(),
            current_groups: authz::mask_list(&auth.groups),
            avatar_url: auth.avatar_url.clone(),
            matched_by: authz_match_label(&auth.matched_by).to_string(),
            login_url: auth_view.login_url,
            logout_url: auth_view.logout_url,
            identity_provider_issuer: auth_view.identity_provider_issuer,
        },
        instance: InstanceSettings { public_base_url },
    }))
}

async fn put_settings(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(req): Json<PutSettingsRequest>,
) -> Result<Json<PutSettingsResponse>, ApiError> {
    let _user = require_user(&state, &headers).await?;
    if req.backup.base_dir.is_some() {
        return Err(
            ApiError::invalid_argument("backup.baseDir is managed by deployment").with_details(
                json!({
                    "reason": "managed_by_deployment",
                    "field": "backup.baseDir",
                }),
            ),
        );
    }
    let now = now_rfc3339().map_err(map_internal)?;

    let existing_resource_monitor = state
        .db
        .get_resource_monitor_settings()
        .await
        .map_err(map_internal)?;
    let mut merged_resource_monitor =
        req.resource_monitor
            .map_or(existing_resource_monitor, |rm| ResourceMonitorSettings {
                enabled: rm.enabled,
                sample_interval_seconds: rm.sample_interval_seconds,
                retention_days: resource_usage::RESOURCE_MONITOR_RETENTION_DAYS,
            });
    if !resource_usage::is_valid_sample_interval_seconds(
        merged_resource_monitor.sample_interval_seconds,
    ) {
        return Err(ApiError::invalid_argument(
            "resourceMonitor.sampleIntervalSeconds must be one of 5/10/30/60/300",
        ));
    }
    merged_resource_monitor.retention_days = resource_usage::RESOURCE_MONITOR_RETENTION_DAYS;

    let existing_schedules = state
        .db
        .get_schedule_settings()
        .await
        .map_err(map_internal)?;
    let mut merged_schedules = existing_schedules;
    if let Some(put) = req.schedules {
        if let Some(v) = put.update_check {
            merged_schedules.update_check = v;
        }
        if let Some(v) = put.ghcr_webhook_audit {
            merged_schedules.ghcr_webhook_audit = v;
        }
    }
    merged_schedules.update_check.cron =
        crate::cron_expr::canonicalize_for_store(&merged_schedules.update_check.cron);
    merged_schedules.ghcr_webhook_audit.cron =
        crate::cron_expr::canonicalize_for_store(&merged_schedules.ghcr_webhook_audit.cron);

    let validate_cron = |expr: &str, field: &str| -> Result<(), ApiError> {
        let normalized = crate::cron_expr::normalize_cron(expr).map_err(|e| {
            ApiError::invalid_argument("cron expression is invalid").with_details(json!({
                "reason": "cron_invalid",
                "field": field,
                "error": e.to_string(),
            }))
        })?;
        Schedule::from_str(&normalized).map_err(|e| {
            ApiError::invalid_argument("cron expression is invalid").with_details(json!({
                "reason": "cron_invalid",
                "field": field,
                "error": e.to_string(),
            }))
        })?;
        Ok(())
    };

    if merged_schedules.update_check.enabled {
        validate_cron(
            &merged_schedules.update_check.cron,
            "schedules.updateCheck.cron",
        )?;
    }
    if merged_schedules.ghcr_webhook_audit.enabled {
        validate_cron(
            &merged_schedules.ghcr_webhook_audit.cron,
            "schedules.ghcrWebhookAudit.cron",
        )?;
    }

    let existing_release_notes = state
        .db
        .get_release_notes_settings()
        .await
        .map_err(map_internal)?;
    let mut merged_release_notes = existing_release_notes;
    if let Some(put) = req.release_notes {
        if let Some(provider) = put.provider {
            merged_release_notes.provider = provider;
        }
        if let Some(octo_rill) = put.octo_rill {
            if let Some(enabled) = octo_rill.enabled {
                merged_release_notes.octo_rill.enabled = enabled;
            }
            if let Some(api_base_url) = octo_rill.api_base_url {
                merged_release_notes.octo_rill.api_base_url = api_base_url;
            }
            if let Some(api_key) = octo_rill.api_key {
                match api_key {
                    Some(value) if is_octo_rill_api_key_mask_literal(value.trim()) => {}
                    other => merged_release_notes.octo_rill.api_key = other,
                }
            }
            if let Some(default_view) = octo_rill.default_view {
                merged_release_notes.octo_rill.default_view = default_view;
            }
        }
    }
    merged_release_notes.octo_rill.api_base_url = merged_release_notes
        .octo_rill
        .api_base_url
        .map(|v| v.trim().to_string())
        .and_then(|v| if v.is_empty() { None } else { Some(v) });
    if let Some(raw) = merged_release_notes.octo_rill.api_base_url.clone() {
        let normalized = normalize_octo_rill_api_base_url(&raw).map_err(|e| {
            ApiError::invalid_argument(e.to_string()).with_details(serde_json::json!({
                "reason": "octo_rill_api_base_url_invalid",
                "field": "releaseNotes.octoRill.apiBaseUrl",
            }))
        })?;
        merged_release_notes.octo_rill.api_base_url = Some(normalized);
    }
    merged_release_notes.octo_rill.api_key = merged_release_notes
        .octo_rill
        .api_key
        .map(|v| v.trim().to_string())
        .and_then(|v| if v.is_empty() { None } else { Some(v) });

    let existing_public_base_url = state
        .db
        .get_instance_public_base_url()
        .await
        .map_err(map_internal)?;
    let mut merged_public_base_url = existing_public_base_url;
    if let Some(instance) = req.instance
        && let Some(value) = instance.public_base_url
    {
        merged_public_base_url = value;
    }
    merged_public_base_url = merged_public_base_url
        .map(|v| v.trim().to_string())
        .and_then(|v| if v.is_empty() { None } else { Some(v) });
    if let Some(raw) = merged_public_base_url {
        let normalized = normalize_public_base_url(&raw).map_err(|e| {
            ApiError::invalid_argument(e.to_string()).with_details(serde_json::json!({
                "reason": "instance_public_base_url_invalid",
                "field": "instance.publicBaseUrl",
            }))
        })?;
        merged_public_base_url = Some(normalized);
    }

    let existing_backup = state.db.get_backup_settings().await.map_err(map_internal)?;
    let merged_backup = BackupSettings {
        enabled: req.backup.enabled,
        require_success: req.backup.require_success,
        base_dir: existing_backup.base_dir,
        skip_targets_over_bytes: req.backup.skip_targets_over_bytes,
    };

    let deploy_check_input = deploy_check_refresh_worker::input_fingerprint(
        "settings",
        &json!({
            "backup": merged_backup,
            "resourceMonitor": merged_resource_monitor,
            "schedules": merged_schedules,
            "releaseNotes": merged_release_notes,
            "instancePublicBaseUrl": merged_public_base_url,
        }),
    );

    state
        .db
        .put_settings(
            &merged_backup,
            &merged_resource_monitor,
            &merged_schedules,
            &merged_release_notes,
            merged_public_base_url,
            &now,
        )
        .await
        .map_err(map_internal)?;
    state
        .management_events
        .publish_change(
            "settings",
            "settings",
            "global",
            json!({ "operation": "updated" }),
        )
        .await;
    let _ = state
        .deploy_check_refresh_worker
        .enqueue_for_change(deploy_check_input)
        .await;
    Ok(Json(PutSettingsResponse { ok: true }))
}

async fn get_deploy_check_report(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<DeployCheckReportEnvelope>, ApiError> {
    let auth = require_user(&state, &headers).await?;
    let cached = state
        .db
        .get_deploy_check_report_snapshot(deploy_check_refresh_worker::DEPLOY_CHECK_SNAPSHOT_KEY)
        .await
        .map_err(map_internal)?;
    let refreshing = state.deploy_check_refresh_worker.is_running();
    let last_error = state.deploy_check_refresh_worker.last_error().await;

    if let Some(row) = cached {
        let mut report = serde_json::from_str::<DeployCheckReportResponse>(&row.report_json)
            .map_err(|err| map_internal(err.into()))?;
        if report.report_boot_id.as_deref()
            != Some(state.deploy_check_refresh_worker.server_boot_id())
        {
            // A persisted report from an earlier process is diagnostic history only. Keep the
            // checklist readable, but never project its startup failure into this boot's UI.
            report.startup_status = Some(DeployCheckStartupStatus::Settled);
            report.startup_failure_key = None;
            report.operation_impacts.clear();
        }
        return Ok(Json(DeployCheckReportEnvelope {
            status: DeployCheckReportStatus::Ready,
            refreshing,
            retry_after_ms: if refreshing {
                Some(deploy_check_refresh_worker::DEPLOY_CHECK_PENDING_RETRY_AFTER_MS)
            } else {
                None
            },
            last_error,
            report: Some(attach_authz_checks(state.as_ref(), report, Ok(auth))),
        }));
    }

    Ok(Json(DeployCheckReportEnvelope {
        status: DeployCheckReportStatus::Pending,
        refreshing,
        retry_after_ms: refreshing
            .then_some(deploy_check_refresh_worker::DEPLOY_CHECK_PENDING_RETRY_AFTER_MS),
        last_error,
        report: None,
    }))
}

async fn post_deploy_check_report_refresh(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<DeployCheckReportEnvelope>, ApiError> {
    let _auth = require_user(&state, &headers).await?;
    let _ = state.deploy_check_refresh_worker.enqueue().await;
    Ok(Json(DeployCheckReportEnvelope {
        status: DeployCheckReportStatus::Pending,
        refreshing: true,
        retry_after_ms: Some(deploy_check_refresh_worker::DEPLOY_CHECK_PENDING_RETRY_AFTER_MS),
        last_error: None,
        report: None,
    }))
}

async fn get_deploy_welcome(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<DeployWelcomeResponse>, ApiError> {
    let _user = require_user(&state, &headers).await?;
    let settings = state
        .db
        .get_deploy_welcome_settings()
        .await
        .map_err(map_internal)?;
    Ok(Json(DeployWelcomeResponse::from(settings)))
}

async fn put_deploy_welcome(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(req): Json<PutDeployWelcomeRequest>,
) -> Result<Json<PutDeployWelcomeResponse>, ApiError> {
    let _user = require_user(&state, &headers).await?;
    let now = now_rfc3339().map_err(map_internal)?;
    state
        .db
        .put_deploy_welcome_settings(req.never_auto_open, &now)
        .await
        .map_err(map_internal)?;
    state
        .management_events
        .publish_change(
            "settings",
            "deploy_welcome",
            "default",
            json!({ "operation": "deploy_welcome_updated" }),
        )
        .await;
    Ok(Json(PutDeployWelcomeResponse {
        ok: true,
        never_auto_open: req.never_auto_open,
        updated_at: Some(now),
    }))
}

async fn require_user(state: &AppState, headers: &HeaderMap) -> Result<RequestAuth, ApiError> {
    authorize_request(state, headers).await
}

/// Produces the identity facts of this request. The scheme decides where they come from; turning
/// them into an authorization decision is shared by every scheme.
async fn current_assertion(
    state: &AppState,
    headers: &HeaderMap,
) -> Result<IdentityAssertion, ApiError> {
    if state.config.auth_scheme != AuthScheme::Oidc {
        return Ok(IdentityAssertion::from_headers(&state.config, headers));
    }
    let Some(token) = auth_session::cookie_token(headers) else {
        return Ok(IdentityAssertion::default());
    };
    let token_hash = auth_session::hash_token(&token);
    let Some(record) = state
        .db
        .load_auth_session(&token_hash)
        .await
        .map_err(map_internal)?
    else {
        return Ok(IdentityAssertion::default());
    };
    let now = auth_session::now();
    if !record.is_active(now) {
        let _ = state.db.delete_auth_session(&token_hash).await;
        return Ok(IdentityAssertion::default());
    }
    // A session minted by an identity provider this deployment no longer trusts must not keep
    // working for the rest of its lifetime, so the stored issuer has to match the configured one.
    let configured_issuer = state
        .config
        .auth_oidc
        .as_ref()
        .map(|oidc| oidc.issuer.trim_end_matches('/'));
    if configured_issuer != Some(record.issuer.trim_end_matches('/')) {
        let _ = state.db.delete_auth_session(&token_hash).await;
        return Ok(IdentityAssertion::default());
    }
    if auth_session::needs_touch(&record.last_seen_at, now)
        && let Some(stamp) = auth_session::format_timestamp(now)
    {
        let _ = state.db.touch_auth_session(&token_hash, &stamp).await;
    }
    Ok(record.assertion())
}

async fn authorize_request(state: &AppState, headers: &HeaderMap) -> Result<RequestAuth, ApiError> {
    let assertion = current_assertion(state, headers).await?;
    match authz::authorize(&state.config, &assertion) {
        Ok(auth) => Ok(auth),
        Err(failure) => Err(authz_error(state, failure)),
    }
}

fn authz_error(state: &AppState, failure: AuthzFailure) -> ApiError {
    let auth_view = authz::config_view(&state.config);
    let details = json!({
        "reason": failure.reason,
        "message": failure.message,
        "scheme": auth_view.scheme,
        "forwardHeaderName": auth_view.forward_header_name,
        "groupHeaderName": auth_view.group_header_name,
        "allowedUserMasked": auth_view.allowed_user_masked,
        "allowedGroupMasked": auth_view.allowed_group_masked,
        "currentUser": failure.current_user,
        "currentGroups": authz::mask_list(&failure.current_groups),
        "avatarUrl": failure.avatar_url,
        "authorizationMode": auth_view.authorization_mode,
        "loginUrl": auth_view.login_url,
        "logoutUrl": auth_view.logout_url,
        "identityProviderIssuer": auth_view.identity_provider_issuer,
    });

    match failure.conclusion {
        AuthzConclusion::Forbidden => ApiError::forbidden().with_details(details),
        AuthzConclusion::Unauthorized => ApiError::auth_required().with_details(details),
    }
}

fn attach_authz_checks(
    state: &AppState,
    mut report: DeployCheckReportResponse,
    auth: Result<RequestAuth, ApiError>,
) -> DeployCheckReportResponse {
    let mut checks = build_authz_checks(state, &auth);
    checks.extend(report.checks);
    report.checks = checks;
    report
}

fn authz_match_label(kind: &AuthzMatchKind) -> &'static str {
    match kind {
        AuthzMatchKind::User => "user",
        AuthzMatchKind::Group => "group",
        AuthzMatchKind::AnonymousDev => "anonymous_dev",
        AuthzMatchKind::Public => "public",
    }
}

fn deploy_check_pass(
    id: &str,
    title: &str,
    summary: &str,
    impact: &str,
    evidence: impl Into<String>,
) -> DeployCheckItem {
    DeployCheckItem {
        id: id.to_string(),
        title: title.to_string(),
        group: DeployCheckGroup::Core,
        required: false,
        status: DeployCheckStatus::Pass,
        na_reason: None,
        summary: summary.to_string(),
        impact: impact.to_string(),
        evidence: evidence.into(),
        recommendation: String::new(),
    }
}

fn deploy_check_fail(
    id: &str,
    title: &str,
    summary: &str,
    impact: &str,
    evidence: impl Into<String>,
    recommendation: &str,
) -> DeployCheckItem {
    DeployCheckItem {
        id: id.to_string(),
        title: title.to_string(),
        group: DeployCheckGroup::Core,
        required: false,
        status: DeployCheckStatus::Fail,
        na_reason: None,
        summary: summary.to_string(),
        impact: impact.to_string(),
        evidence: evidence.into(),
        recommendation: recommendation.to_string(),
    }
}

fn build_authz_checks(
    state: &AppState,
    auth: &Result<RequestAuth, ApiError>,
) -> Vec<DeployCheckItem> {
    let scheme = state.config.auth_scheme.as_str();
    let allowlist_configured =
        state.config.auth_allowed_user.is_some() || state.config.auth_allowed_group.is_some();
    let configured = state.config.auth_scheme == AuthScheme::Public || allowlist_configured;
    let allowlist_evidence = format!(
        "user={}; group={}",
        authz::mask_value(state.config.auth_allowed_user.as_deref())
            .unwrap_or_else(|| "unset".to_string()),
        authz::mask_value(state.config.auth_allowed_group.as_deref())
            .unwrap_or_else(|| "unset".to_string()),
    );
    let config_evidence = match state.config.auth_scheme {
        AuthScheme::Public => "scheme=public; no identity is required".to_string(),
        AuthScheme::Forward => format!(
            "scheme=forward; {allowlist_evidence}; forwardHeader={}; groupHeader={}",
            state.config.auth_forward_header_name, state.config.auth_group_header_name,
        ),
        AuthScheme::Oidc => format!(
            "scheme=oidc; {allowlist_evidence}; issuer={}; userClaim={}; groupsClaim={}",
            state
                .config
                .auth_oidc
                .as_ref()
                .map(|oidc| oidc.issuer.as_str())
                .unwrap_or("unset"),
            state
                .config
                .auth_oidc
                .as_ref()
                .map(|oidc| oidc.user_claim.as_str())
                .unwrap_or("unset"),
            state
                .config
                .auth_oidc
                .as_ref()
                .map(|oidc| oidc.groups_claim.as_str())
                .unwrap_or("unset"),
        ),
    };
    let (config_summary, config_impact) = match state.config.auth_scheme {
        AuthScheme::Public => (
            "public mode accepts every request",
            "公开模式由部署显式选择，任何访问者都可使用全部功能",
        ),
        _ if allowlist_configured => (
            "authorization target is configured",
            "未配置允许用户/组时，生产环境无法判断谁可访问 Dockrev",
        ),
        _ => (
            "authorization target is missing",
            "未配置允许用户/组时，生产环境无法判断谁可访问 Dockrev",
        ),
    };
    let config_check = if configured {
        deploy_check_pass(
            "core.auth_authorization_config",
            "项目鉴权目标已配置",
            config_summary,
            config_impact,
            config_evidence,
        )
    } else {
        deploy_check_fail(
            "core.auth_authorization_config",
            "项目鉴权目标已配置",
            config_summary,
            config_impact,
            config_evidence,
            "设置 `DOCKREV_AUTH_ALLOWED_USER` 或 `DOCKREV_AUTH_ALLOWED_GROUP`（二选一或同时设置），或把 `DOCKREV_AUTH_MODE` 改为 public。",
        )
    };

    let request_check = match auth {
        Ok(request_auth) => deploy_check_pass(
            "core.auth_request_authorization",
            "当前请求满足项目鉴权",
            "request is authorized for Dockrev",
            "不满足时，当前访问者会看到未授权或无权访问提示页",
            format!(
                "scheme={scheme}; currentUser={}; currentGroups={}; matchedBy={}",
                authz::mask_value(request_auth.user.as_deref())
                    .unwrap_or_else(|| "missing".to_string()),
                if request_auth.groups.is_empty() {
                    "missing".to_string()
                } else {
                    authz::mask_list(&request_auth.groups).join(",")
                },
                authz_match_label(&request_auth.matched_by),
            ),
        ),
        Err(_) => deploy_check_fail(
            "core.auth_request_authorization",
            "当前请求满足项目鉴权",
            "request is not authorized for Dockrev",
            "不满足时，当前访问者会看到未授权或无权访问提示页",
            format!("scheme={scheme}; currentUser=missing; currentGroups=missing"),
            match state.config.auth_scheme {
                AuthScheme::Oidc => {
                    "确认身份提供方下发了配置的用户名或组 claim，并让当前身份命中 `DOCKREV_AUTH_ALLOWED_USER` 或 `DOCKREV_AUTH_ALLOWED_GROUP`。"
                }
                _ => {
                    "确认 Traefik/Authelia 已注入正确的 Forward Auth 用户/组头，并让当前身份命中 `DOCKREV_AUTH_ALLOWED_USER` 或 `DOCKREV_AUTH_ALLOWED_GROUP`。"
                }
            },
        ),
    };

    vec![config_check, request_check]
}

fn validate_scope(
    scope: &JobScope,
    stack_id: Option<&str>,
    service_id: Option<&str>,
) -> Result<(), ApiError> {
    match scope {
        JobScope::All => Ok(()),
        JobScope::Stack => {
            if stack_id.unwrap_or_default().is_empty() {
                return Err(ApiError::invalid_argument(
                    "stackId is required for scope=stack",
                ));
            }
            Ok(())
        }
        JobScope::Service => {
            if service_id.unwrap_or_default().is_empty() {
                return Err(ApiError::invalid_argument(
                    "serviceId is required for scope=service",
                ));
            }
            Ok(())
        }
    }
}

fn now_rfc3339() -> anyhow::Result<String> {
    Ok(time::OffsetDateTime::now_utc().format(&time::format_description::well_known::Rfc3339)?)
}

fn map_internal(err: anyhow::Error) -> ApiError {
    tracing::error!(error = %err, "internal error");
    ApiError::internal("internal error").with_details(json!({"cause": err.to_string()}))
}

fn map_ghcr_sync_enqueue_error(err: anyhow::Error) -> ApiError {
    for cause in err.chain() {
        match cause.to_string().as_str() {
            "invalid fullName" => return ApiError::invalid_argument("invalid fullName"),
            "no tracked repos selected" => {
                return ApiError::invalid_argument("no tracked repos selected");
            }
            "repo is not selected" => return ApiError::invalid_argument("repo is not selected"),
            "repo is not tracked" => return ApiError::not_found("repo is not tracked"),
            "repo unregister in progress" => {
                return ApiError::conflict("repo unregister in progress");
            }
            _ => {}
        }
    }

    map_internal(err)
}

fn map_github_owner_resolve_error(owner: &str, err: anyhow::Error) -> ApiError {
    if let Some(status) = github_http_status_from_error(&err)
        && (status == 401 || status == 403)
    {
        return ApiError::invalid_argument("github pat is invalid or lacks required scopes")
            .with_details(json!({
                "reason":"ghcr_pat_invalid_or_scope_insufficient",
                "owner": owner,
                "status": status,
                "cause": err.to_string(),
            }));
    }

    if github_error_is_timeout(&err) {
        return ApiError::internal("github upstream timeout").with_details(json!({
            "reason":"github_upstream_timeout",
            "owner": owner,
            "cause": err.to_string(),
        }));
    }

    ApiError::internal("github upstream unavailable").with_details(json!({
        "reason":"github_upstream_unavailable",
        "owner": owner,
        "status": github_http_status_from_error(&err),
        "cause": err.to_string(),
    }))
}

fn github_http_status_from_error(err: &anyhow::Error) -> Option<u16> {
    for cause in err.chain() {
        let text = cause.to_string();
        if let Some(rest) = text.strip_prefix("github http ") {
            let head = rest.split(':').next()?.trim();
            let status_token = head.split_whitespace().next()?;
            if let Ok(status) = status_token.parse::<u16>() {
                return Some(status);
            }
        }
    }
    None
}

fn github_error_is_timeout(err: &anyhow::Error) -> bool {
    if err
        .chain()
        .filter_map(|cause| cause.downcast_ref::<reqwest::Error>())
        .any(reqwest::Error::is_timeout)
    {
        return true;
    }
    let lower = err.to_string().to_ascii_lowercase();
    lower.contains("timed out") || lower.contains("timeout")
}

fn merge_secret(target: &mut Option<String>, existing: Option<String>) {
    let keep = match target.as_deref() {
        None => true,
        Some(v) => {
            let trimmed = v.trim();
            is_mask_literal(trimmed) || trimmed.is_empty()
        }
    };
    if keep {
        *target = existing;
    }
}

fn merge_telegram_chat_id(target: &mut Option<String>, existing: Option<String>) {
    match target.take() {
        None => *target = existing,
        Some(value) => {
            let trimmed = value.trim();
            if is_mask_literal(trimmed) {
                *target = existing;
            } else if trimmed.is_empty() {
                *target = None;
            } else {
                *target = Some(trimmed.to_string());
            }
        }
    }
}

fn is_mask_literal(value: &str) -> bool {
    value == "******" || value == "••••••••••••••••"
}

fn is_octo_rill_api_key_mask_literal(value: &str) -> bool {
    let trimmed = value.trim();
    !trimmed.is_empty() && trimmed.chars().all(|c| c == '*' || c == '•')
}
