use std::{
    collections::{BTreeMap, BTreeSet},
    path::Path,
    sync::{Arc, Mutex},
    time::Instant,
};

use anyhow::Context as _;
use rusqlite::{OptionalExtension as _, TransactionBehavior, params};
use tokio_rusqlite::Connection;

mod auth_sessions;
mod auto_update;
mod auto_update_hydration;
mod backups;
mod discovery;
mod github_packages;
mod job_logs;
mod job_summaries;
mod jobs;
mod lifecycle_events;
mod new_version_discoveries;
mod new_version_notifications;
mod notification_anomalies;
mod notification_items;
mod notification_outbox;
mod notification_summaries;
mod repo_links;
mod resource_usage;
mod schema;
mod schema_path;
mod service_operation_recovery;
mod service_operations;
mod settings;
mod snapshots;
mod sqlite_maintenance;
mod stack_compose_projects;
mod stack_record_deletion;
mod stacks;
mod stacks_accepted_state;
mod stacks_backup_targets;
mod tag_history;
mod update_stops;
mod version_update_observations;

pub(super) fn canonical_digest_sql(column: &str) -> String {
    format!(
        "CASE WHEN NULLIF(TRIM({column}), '') IS NULL THEN NULL WHEN instr(lower(trim({column})), ':') = 0 THEN 'sha256:' || lower(trim({column})) ELSE lower(trim({column})) END"
    )
}

pub(super) fn strict_canonical_digest_sql(column: &str) -> String {
    let value = format!("lower(trim({column}))");
    let payload = format!("substr({value}, 8)");
    format!(
        "CASE WHEN NULLIF(TRIM({column}), '') IS NULL THEN NULL WHEN length({value}) = 71 AND substr({value}, 1, 7) = 'sha256:' AND NOT ({payload} GLOB '*[^0-9a-f]*') THEN {value} WHEN length({value}) = 64 AND NOT ({value} GLOB '*[^0-9a-f]*') THEN 'sha256:' || {value} ELSE NULL END"
    )
}

fn release_cancelled_auto_policy_job_service_leases_tx(
    tx: &rusqlite::Transaction<'_>,
    job_id: &str,
) -> rusqlite::Result<usize> {
    tx.execute(
        r#"
UPDATE services
SET accepted_state_generation = (
  SELECT target.opened_generation + 1
  FROM job_service_targets target
  WHERE target.job_id = ?1
    AND target.service_id = services.id
    AND target.opened_generation = services.accepted_state_generation
    AND target.opened_generation % 2 = 1
)
WHERE EXISTS (
  SELECT 1 FROM jobs
  WHERE id = ?1 AND status = 'cancelled' AND created_by = 'auto-policy'
)
  AND accepted_state_generation % 2 = 1
  AND EXISTS (
    SELECT 1
    FROM job_service_targets target
    WHERE target.job_id = ?1
      AND target.service_id = services.id
      AND target.opened_generation = services.accepted_state_generation
  )
"#,
        [job_id],
    )
}

fn release_stale_cancelled_auto_policy_job_service_leases_tx(
    tx: &rusqlite::Transaction<'_>,
) -> rusqlite::Result<usize> {
    tx.execute(
        r#"
UPDATE services
SET accepted_state_generation = (
  SELECT target.opened_generation + 1
  FROM job_service_targets target
  JOIN jobs ON jobs.id = target.job_id
  WHERE target.service_id = services.id
    AND target.opened_generation = services.accepted_state_generation
    AND target.opened_generation % 2 = 1
    AND jobs.status = 'cancelled'
    AND jobs.created_by = 'auto-policy'
  ORDER BY jobs.finished_at DESC, jobs.id DESC
  LIMIT 1
)
WHERE accepted_state_generation % 2 = 1
  AND EXISTS (
    SELECT 1
    FROM job_service_targets target
    JOIN jobs ON jobs.id = target.job_id
    WHERE target.service_id = services.id
      AND target.opened_generation = services.accepted_state_generation
      AND target.opened_generation % 2 = 1
      AND jobs.status = 'cancelled'
      AND jobs.created_by = 'auto-policy'
  )
"#,
        [],
    )
}

pub(super) fn summary_stack_ids(summary: &serde_json::Value) -> Vec<String> {
    summary
        .get("changedStackIds")
        .and_then(serde_json::Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(serde_json::Value::as_str)
        .filter(|id| !id.trim().is_empty())
        .map(ToOwned::to_owned)
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect()
}

pub(super) fn append_management_entity_if_missing(
    entities: &mut Vec<crate::management_events::ManagementEventEntity>,
    entity_type: &str,
    id: &str,
) {
    if entities
        .iter()
        .any(|entity| entity.entity_type == entity_type && entity.id == id)
    {
        return;
    }
    entities.push(crate::management_events::ManagementEventEntity {
        entity_type: entity_type.to_string(),
        id: id.to_string(),
    });
}

pub(crate) use jobs::JobListFilters;
pub(crate) use lifecycle_events::{ServiceLifecycleEventInput, ServiceLifecycleEventRow};
pub(crate) use service_operations::{
    AcceptedStateCasOutcome, AutoPolicyEnqueueGuard, SelectedServiceOperationBaseline,
    ServiceAcceptedState, ServiceAcceptedStateSettlement, ServiceOperationAcquireOutcome,
    ServiceOperationTarget,
};
pub(crate) use stack_record_deletion::{StackRecordDeletionCommit, StackRecordDeletionSnapshot};
pub(crate) use update_stops::{UpdateStopControl, UpdateStopRequestOutcome};

pub(crate) const BACKUP_CLEANUP_DELETE_INTENT_PREFIX: &str = "__dockrev_cleanup_delete_intent__:";
pub(crate) const BACKUP_CLEANUP_DELETE_INTENT_LEGACY: &str = "__dockrev_cleanup_delete_intent__";
pub(crate) const BACKUP_CLEANUP_DELETE_COMPLETED_PREFIX: &str =
    "__dockrev_cleanup_delete_completed__:";

pub(crate) use new_version_discoveries::{
    candidate_tag_allows_settled_fallback, canonical_candidate_identity_tag,
    canonical_visible_version_tag, collect_new_version_discovery_candidates_from_rows,
    count_new_version_discoveries_from_rows, infer_stable_candidate_display_tag_from_rows,
    list_new_version_discoveries_for_services_conn, new_version_discovery_notification_targets,
    normalize_discovery_key, stable_candidate_display_tag, stable_candidate_display_tag_from_tags,
};
pub(crate) use new_version_notifications::{
    NotificationTargetKey, StableCandidateDisplayTagsByNotificationTarget,
    list_stable_candidate_display_tags_for_notification_targets_conn,
};
pub(crate) use notification_anomalies::NotificationAnomalyObservation;
pub(crate) use notification_anomalies::NotificationAnomalyOccurrence;
pub(crate) use notification_items::{
    NOTIFICATION_KIND_GHCR_ANOMALY, NOTIFICATION_KIND_JOB_FINISHED, NOTIFICATION_KIND_NEW_VERSION,
    NotificationInboxPage, NotificationItemDraft, NotificationItemRow,
};
pub(crate) use notification_summaries::{
    NotificationGhcrSummaryEntry, NotificationVersionSummaryEntry,
    format_ghcr_anomaly_notification_body, format_ghcr_anomaly_notification_title,
    format_job_notification_summary, format_new_version_notification_body,
    format_new_version_notification_title, notification_version_tag_is_readable,
};

use crate::{
    api::types::{
        BackupSettings, BackupTarget, BackupTargetOverrides, BackupTargetPolicy, Candidate,
        ComposeConfig, ComposeRef, DeployWelcomeSettings, GitHubPackagesRepoDb,
        GitHubPackagesSettingsDb, GitHubPackagesTargetDb, GitHubPackagesWebhookDeliveryDb,
        GitHubPackagesWebhookDeliverySummary, IgnoreMatch, IgnoreRule, IgnoreRuleMatch,
        IgnoreRuleScope, JobListItem, JobLogLine, JobScope, JobType, NotificationSettings,
        OctoRillReleaseNotesSettings, ReleaseNotesSettings, ReleaseNotesView,
        ResourceMonitorSettings, ScheduleItemSettings, SchedulesSettings, Service, ServiceHomepage,
        ServiceResourceSample, ServiceSettings, ServiceUpdateGuard, StackListItem, StackRecord,
        StackStatus, TernaryChoice, VersionInferenceState,
    },
    management_events::ManagementEventHub,
};

#[derive(Clone, Debug)]
pub struct BackupCleanupItem {
    pub id: String,
    pub stack_id: String,
    pub job_id: Option<String>,
    pub artifact_path: String,
    pub last_cleanup_error: Option<String>,
}

#[derive(Clone, Debug)]
pub struct ServiceBackupRecordRow {
    pub backup_id: String,
    pub job_id: Option<String>,
    pub scope: String,
    pub status: String,
    pub created_at: String,
    pub finished_at: Option<String>,
    pub artifact_path: Option<String>,
    pub size_bytes: Option<u64>,
    pub cleanup_after: Option<String>,
    pub deleted_at: Option<String>,
    pub last_cleanup_attempt_at: Option<String>,
    pub last_cleanup_error: Option<String>,
    pub missing_at: Option<String>,
    pub error: Option<String>,
    pub job_summary_json: serde_json::Value,
}

#[derive(Clone, Debug)]
pub struct ComposeServiceSpec {
    pub name: String,
    pub image_ref: String,
    pub image_tag: String,
    pub homepage: Option<ServiceHomepage>,
    pub update_guard: Option<ServiceUpdateGuard>,
    pub backup_bind_paths: Vec<String>,
    pub backup_volume_names: Vec<String>,
}

#[derive(Clone, Debug)]
pub struct ServiceBackupTargetsUpdate {
    #[allow(dead_code)]
    pub stack_targets: Vec<BackupTarget>,
    pub bind_paths: Vec<ServiceBackupTargetPolicyRow>,
    pub volume_names: Vec<ServiceBackupTargetPolicyRow>,
}

#[derive(Clone, Debug)]
pub struct ServiceBackupTargetPolicyRow {
    pub key: String,
    pub policy: BackupTargetPolicy,
}

pub(crate) fn service_policy_rows_from_overrides(
    overrides: &BackupTargetOverrides,
) -> Vec<(String, ServiceBackupTargetPolicyRow)> {
    let mut rows = Vec::new();
    for (key, choice) in &overrides.bind_paths {
        rows.push((
            "bind".to_string(),
            ServiceBackupTargetPolicyRow {
                key: key.clone(),
                policy: choice_to_policy(choice),
            },
        ));
    }
    for (key, choice) in &overrides.volume_names {
        rows.push((
            "volume".to_string(),
            ServiceBackupTargetPolicyRow {
                key: key.clone(),
                policy: choice_to_policy(choice),
            },
        ));
    }
    rows
}

pub(crate) fn choice_to_policy(choice: &TernaryChoice) -> BackupTargetPolicy {
    match choice {
        TernaryChoice::Skip => BackupTargetPolicy::Disabled,
        TernaryChoice::Force => BackupTargetPolicy::StopRelatedServices,
        TernaryChoice::Inherit => BackupTargetPolicy::LiveBackup,
    }
}

#[derive(Clone, Debug)]
pub struct ServiceForCheck {
    pub id: String,
    pub name: String,
    pub image_ref: String,
    pub image_tag: String,
    pub current_digest: Option<String>,
    pub current_runtime_started_at: Option<String>,
    pub current_resolved_tag: Option<String>,
    pub current_resolved_tags_json: Option<String>,
    pub candidate_tag: Option<String>,
    pub candidate_digest: Option<String>,
    pub candidate_resolved_tag: Option<String>,
    pub candidate_arch_match: Option<String>,
    pub candidate_arch_json: Option<String>,
    pub ignore_rule_id: Option<String>,
    pub ignore_reason: Option<String>,
    pub checked_at: Option<String>,
    pub accepted_state_generation: i64,
}

#[derive(Clone, Debug)]
pub struct ServiceForRuntimeScan {
    pub id: String,
    pub name: String,
    pub image_ref: String,
    pub image_tag: String,
    pub current_digest: Option<String>,
    pub current_runtime_started_at: Option<String>,
    pub current_resolved_tag: Option<String>,
    pub current_resolved_tags_json: Option<String>,
    pub candidate_tag: Option<String>,
    pub candidate_digest: Option<String>,
    pub candidate_resolved_tag: Option<String>,
    pub candidate_arch_match: Option<String>,
    pub candidate_arch_json: Option<String>,
    pub ignore_rule_id: Option<String>,
    pub ignore_reason: Option<String>,
    pub checked_at: Option<String>,
    pub accepted_state_generation: i64,
}

#[derive(Clone, Debug)]
pub struct ServiceSnapshotTarget {
    pub image_ref: String,
    pub current_tag: String,
    pub current_digest: Option<String>,
    pub candidate_digest: Option<String>,
}

#[derive(Clone, Debug)]
pub struct StoredServiceSettings {
    pub settings: ServiceSettings,
    pub repo_url_auto_disabled: bool,
    pub auto_update_policy: crate::api::types::AutoUpdatePolicy,
}

#[derive(Clone, Debug)]
pub struct AutoUpdatePendingInput {
    pub id: String,
    pub policy_scope_type: String,
    pub policy_scope_id: String,
    pub rule_id: String,
    pub stack_id: String,
    pub service_id: String,
    pub source_check_job_id: String,
    pub candidate_tag: String,
    pub candidate_display_tag: String,
    pub candidate_digest: String,
    pub current_display_tag: String,
    pub first_seen_at: String,
    pub due_at: String,
    pub min_age_seconds: u32,
    pub min_version_lag: u32,
    pub summary_json: serde_json::Value,
    pub candidate_id: Option<String>,
}

#[derive(Clone, Debug)]
#[allow(dead_code)]
pub struct AutoUpdatePendingRow {
    pub id: String,
    pub policy_scope_type: String,
    pub policy_scope_id: String,
    pub rule_id: String,
    pub stack_id: String,
    pub service_id: String,
    pub source_check_job_id: String,
    pub candidate_tag: String,
    pub candidate_display_tag: String,
    pub candidate_digest: String,
    pub current_display_tag: String,
    pub first_seen_at: String,
    pub due_at: String,
    pub min_age_seconds: u32,
    pub min_version_lag: u32,
    pub status: String,
    pub update_job_id: Option<String>,
    pub summary_json: serde_json::Value,
    pub candidate_id: Option<String>,
}

#[derive(Clone, Debug)]
pub struct AutoUpdateCandidateInput {
    pub id: String,
    pub stack_id: String,
    pub service_id: String,
    pub image_ref: String,
    pub raw_tag: String,
    pub candidate_digest: String,
    pub resolved_version: Option<String>,
    pub status: String,
    pub reason: Option<String>,
    pub attempts: u32,
    pub retry_at: Option<String>,
    pub discovered_at: String,
    pub source_job_id: String,
    pub source: String,
    pub current_tag: String,
    pub current_display_tag: String,
    pub current_digest: Option<String>,
}

#[derive(Clone, Debug)]
pub struct AutoUpdateCandidateSettlementInput {
    pub service_id: String,
    pub candidate_digest: String,
    pub status: String,
    pub resolved_version: Option<String>,
    pub resolved_tags: Option<Vec<String>>,
    pub reason: Option<String>,
    pub last_error: Option<String>,
    pub attempts: u32,
    pub evidence_generation: i64,
    pub retry_at: Option<String>,
    pub settled_at: Option<String>,
    pub now: String,
}

#[derive(Clone, Debug)]
pub struct AutoUpdateCandidateRow {
    pub id: String,
    pub stack_id: String,
    pub service_id: String,
    pub image_ref: String,
    pub raw_tag: String,
    pub candidate_digest: String,
    pub resolved_version: Option<String>,
    pub resolved_tags: Option<Vec<String>>,
    pub status: String,
    pub reason: Option<String>,
    pub attempts: u32,
    pub retry_at: Option<String>,
    pub discovered_at: String,
    pub source_job_id: String,
    pub source: String,
    pub current_tag: String,
    pub current_display_tag: String,
    pub current_digest: Option<String>,
    #[allow(dead_code)]
    pub settled_at: Option<String>,
    #[allow(dead_code)]
    pub updated_at: String,
    pub policy_status: Option<String>,
    pub policy_reason: Option<String>,
    pub policy_rule_id: Option<String>,
    pub policy_evaluated_at: Option<String>,
    pub policy_scope_type: Option<String>,
    pub policy_scope_id: Option<String>,
    pub update_job_id: Option<String>,
    pub last_error: Option<String>,
    pub superseded_at: Option<String>,
    pub superseded_by_candidate_id: Option<String>,
    pub hydration_origin: Option<String>,
    pub evidence_generation: i64,
}

#[derive(Clone, Debug)]
pub struct RepoLinkBackfillTarget {
    pub service_id: String,
    #[allow(dead_code)]
    pub stack_id: String,
    pub stack_name: String,
    pub service_name: String,
    pub snapshot_target: ServiceSnapshotTarget,
    pub repo_url_auto_disabled: bool,
}

#[derive(Clone, Debug)]
pub struct VersionInferenceServiceTargetRow {
    pub image_ref: String,
    pub image_tag: String,
    pub candidate_tag: Option<String>,
}

#[derive(Clone, Debug)]
pub struct ImageDigestTagsSnapshotRow {
    pub image_repo: String,
    #[cfg_attr(not(test), allow(dead_code))]
    pub digest: String,
    pub host_platform: String,
    pub snapshot_json: String,
    pub checked_at: String,
    pub updated_at: String,
}

#[derive(Clone, Debug)]
pub struct CleanupInventorySnapshotRow {
    #[allow(dead_code)]
    pub snapshot_key: String,
    pub snapshot_json: String,
    pub checked_at: String,
    #[allow(dead_code)]
    pub updated_at: String,
}

#[derive(Clone, Debug)]
pub struct DeployCheckReportSnapshotRow {
    #[allow(dead_code)]
    pub snapshot_key: String,
    pub report_json: String,
    #[allow(dead_code)]
    pub checked_at: String,
    #[allow(dead_code)]
    pub updated_at: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NewVersionDiscoveryRow {
    pub service_id: String,
    pub image_ref: String,
    pub source_job_id: String,
    pub discovered_at: String,
    pub current_digest: String,
    pub current_display_tag: String,
    pub current_tag: String,
    pub candidate_tag: String,
    pub candidate_digest: String,
    pub candidate_display_tag: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NewVersionDiscoveryCandidate {
    pub identity_key: String,
    pub version: String,
    pub first_discovered_at: Option<String>,
}

#[derive(Clone, Debug)]
pub struct ServiceNewVersionTimelineContext {
    pub image_ref: String,
    pub current_digest: Option<String>,
    pub current_runtime_started_at: Option<String>,
    pub current_resolved_tag: Option<String>,
    pub current_tag: String,
    pub candidate_tag: Option<String>,
    pub candidate_resolved_tag: Option<String>,
    pub candidate_digest: Option<String>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct ServiceResourceSampleInput {
    pub service_id: String,
    pub sampled_at: String,
    pub cpu_percent: f64,
    pub mem_used_bytes: Option<u64>,
    pub mem_limit_bytes: Option<u64>,
    pub net_rx_bytes: Option<u64>,
    pub net_tx_bytes: Option<u64>,
    pub block_read_bytes: Option<u64>,
    pub block_write_bytes: Option<u64>,
    pub pids: Option<u64>,
    pub container_count: u32,
}

#[derive(Clone, Debug)]
pub struct ServiceResourceTarget {
    pub service_id: String,
    pub service_name: String,
    pub compose_project: String,
}

#[allow(dead_code)]
#[derive(Clone, Debug)]
pub struct ServiceResourceLatestSampleRow {
    pub service_id: String,
    pub sampled_at: Option<String>,
    pub cpu_percent: Option<f64>,
    pub mem_used_bytes: Option<u64>,
    pub mem_limit_bytes: Option<u64>,
    pub net_rx_bytes: Option<u64>,
    pub net_tx_bytes: Option<u64>,
    pub prev_sampled_at: Option<String>,
    pub prev_net_rx_bytes: Option<u64>,
    pub prev_net_tx_bytes: Option<u64>,
}

#[allow(dead_code)]
#[derive(Clone, Debug)]
pub struct ServiceResourceRecentCountRow {
    pub service_id: String,
    pub sample_count: u32,
}

#[derive(Clone, Debug)]
pub struct LegacyMetricSampleRow {
    pub id: i64,
    pub sample: ServiceResourceSampleInput,
}

#[derive(Clone, Debug, PartialEq)]
pub struct LegacyMetricLatestSampleRow {
    pub legacy_sample_id: Option<i64>,
    pub service_id: String,
    pub sampled_at: String,
    pub cpu_percent: f64,
    pub mem_used_bytes: Option<u64>,
    pub mem_limit_bytes: Option<u64>,
    pub net_rx_bytes: Option<u64>,
    pub net_tx_bytes: Option<u64>,
    pub block_read_bytes: Option<u64>,
    pub block_write_bytes: Option<u64>,
    pub pids: Option<u64>,
    pub container_count: u32,
    pub prev_sampled_at: Option<String>,
    pub prev_net_rx_bytes: Option<u64>,
    pub prev_net_tx_bytes: Option<u64>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct LegacyMetricFingerprint {
    pub max_id: i64,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct LegacyMetricRevision {
    pub raw_revision: u64,
    pub latest_revision: u64,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct LegacyMetricCoverageRow {
    pub service_id: String,
    pub raw_sample_count: u64,
    pub latest_sampled_at: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct LegacyMetricRollupCoverageRow {
    pub service_id: String,
    pub resolution_seconds: u32,
    pub bucket_start: String,
    pub sample_count: u64,
}

#[derive(Clone, Debug)]
pub struct MetricsMigrationState {
    pub state: String,
    pub target_identity: Option<String>,
}

#[derive(Clone, Debug)]
pub struct HomepageNavServiceRow {
    pub stack_id: String,
    pub stack_name: String,
    pub stack_last_check_at: String,
    pub service: Service,
}

#[derive(Clone, Debug)]
pub struct PublicNavigationServiceRow {
    pub stack_id: String,
    pub service_name: String,
    pub homepage: Option<ServiceHomepage>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ServiceTagSuggestion {
    pub tag: String,
    pub last_used_at: String,
    pub source: String,
    pub use_count: u32,
}

#[cfg(test)]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NewVersionNotificationRecord {
    pub id: String,
    pub service_id: String,
    pub job_id: String,
    pub reason: String,
    pub image_ref: String,
    pub image_tag: String,
    pub current_tag: String,
    pub current_display_tag: String,
    pub candidate_tag: String,
    pub candidate_display_tag: String,
    pub candidate_digest: String,
    pub status: String,
    pub sent_channels: Vec<String>,
    pub created_at: String,
    pub sent_at: Option<String>,
    pub superseded_at: Option<String>,
    pub last_error: Option<String>,
}

#[derive(Clone, Debug)]
pub struct NewVersionNotificationPending {
    pub id: String,
    pub service_id: String,
    pub job_id: String,
    pub reason: String,
    pub image_ref: String,
    pub image_tag: String,
    pub current_tag: String,
    pub current_display_tag: String,
    pub candidate_tag: String,
    pub candidate_display_tag: String,
    pub candidate_digest: String,
    pub created_at: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum NewVersionNotificationReserveResult {
    Reserved(String),
    AlreadyPending(String),
    SkippedDuplicate,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CurrentNewVersionNotificationTarget {
    pub service_id: String,
    pub image_ref: String,
    pub image_tag: String,
    pub candidate_digest: Option<String>,
}

#[derive(Clone, Debug)]
pub struct GithubWebhookServiceTarget {
    pub stack_id: String,
    pub service_id: String,
    pub image_ref: String,
}

#[derive(Clone, Debug)]
pub struct DiscoveredComposeProjectRecord {
    pub stack_id: Option<String>,
}

#[derive(Clone, Debug)]
pub struct PersistedDiscoveredComposeProject {
    pub project: String,
    pub stack_id: Option<String>,
    pub status: String,
    pub compose_files: Option<Vec<String>>,
}

#[derive(Clone, Debug)]
pub struct DiscoveredComposeProjectUpsert {
    pub project: String,
    pub stack_id: Option<String>,
    pub status: String,
    pub last_seen_at: Option<String>,
    pub last_scan_at: String,
    pub last_error: Option<String>,
    pub last_config_files: Option<Vec<String>>,
    pub unarchive_if_active: bool,
}

#[derive(Clone)]
pub struct Db {
    conn: Connection,
    slow_job_claim_warnings: Arc<Mutex<BTreeMap<String, Instant>>>,
    management_events: Arc<ManagementEventHub>,
}

#[derive(Clone, Debug)]
pub struct JobLogRow {
    pub id: i64,
    pub ts: String,
    pub level: String,
    pub msg: String,
}

#[derive(Clone, Debug)]
pub struct JobEventLogRow {
    pub id: i64,
    pub job_id: String,
    pub ts: String,
    pub msg: String,
}

#[derive(Clone, Debug)]
#[allow(dead_code)]
pub struct GitHubPackagesDeliveryEventRow {
    pub id: i64,
    pub payload_json: String,
}

#[derive(Clone, Debug)]
pub struct GitHubPackagesWebhookDeliveryRecordInput {
    pub delivery_id: String,
    pub received_at: String,
    pub owner: Option<String>,
    pub repo: Option<String>,
    pub event: Option<String>,
    pub action: Option<String>,
    pub decision: String,
    pub reason: Option<String>,
    pub response_status: Option<u16>,
    pub job_id: Option<String>,
    pub job_ids: Vec<String>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ArchivedFilter {
    Exclude,
    Include,
    Only,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum StackStateFilter {
    Present,
    Missing,
    All,
}

impl StackStateFilter {
    pub(crate) fn where_clause(self) -> &'static str {
        match self {
            Self::Present => {
                "AND NOT (EXISTS (SELECT 1 FROM discovered_compose_projects d WHERE d.stack_id = s.id AND d.status = 'missing') AND NOT EXISTS (SELECT 1 FROM discovered_compose_projects d WHERE d.stack_id = s.id AND d.status <> 'missing'))"
            }
            Self::Missing => {
                "AND EXISTS (SELECT 1 FROM discovered_compose_projects d WHERE d.stack_id = s.id AND d.status = 'missing') AND NOT EXISTS (SELECT 1 FROM discovered_compose_projects d WHERE d.stack_id = s.id AND d.status <> 'missing')"
            }
            Self::All => "",
        }
    }
}

fn parse_github_packages_delivery_job_ids(
    job_id: Option<&str>,
    job_ids_json: Option<&str>,
) -> Vec<String> {
    let mut job_ids = job_ids_json
        .and_then(|raw| serde_json::from_str::<Vec<String>>(raw).ok())
        .unwrap_or_default();
    if job_ids.is_empty()
        && let Some(job_id) = job_id.filter(|value| !value.is_empty())
    {
        job_ids.push(job_id.to_string());
    }
    job_ids
}

#[derive(Clone, Debug)]
pub enum PendingJobUpsert {
    Inserted,
    Reused(Box<JobListItem>),
}

pub(super) fn map_job_list_item_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<JobListItem> {
    let summary_json: String = row.get(13)?;
    let summary: serde_json::Value = serde_json::from_str(&summary_json).map_err(|e| {
        rusqlite::Error::FromSqlConversionFailure(0, rusqlite::types::Type::Text, Box::new(e))
    })?;
    Ok(JobListItem {
        id: row.get(0)?,
        r#type: JobType::from_str(&row.get::<_, String>(1)?),
        scope: JobScope::from_str(&row.get::<_, String>(2)?),
        stack_id: row.get(3)?,
        service_id: row.get(4)?,
        status: row.get(5)?,
        created_by: row.get(6)?,
        reason: row.get(7)?,
        created_at: row.get(8)?,
        started_at: row.get(9)?,
        finished_at: row.get(10)?,
        allow_arch_mismatch: row.get::<_, i64>(11)? != 0,
        backup_mode: row.get(12)?,
        summary_json: summary,
    })
}

fn job_is_stale(existing: &JobListItem, now: &str, stale_threshold: time::Duration) -> bool {
    let started_at = existing
        .started_at
        .as_deref()
        .unwrap_or(existing.created_at.as_str());
    time::OffsetDateTime::parse(started_at, &time::format_description::well_known::Rfc3339)
        .ok()
        .and_then(|started| {
            time::OffsetDateTime::parse(now, &time::format_description::well_known::Rfc3339)
                .ok()
                .map(|cur| cur - started)
        })
        .is_some_and(|age| age > stale_threshold)
}

fn terminate_job_as_failed_tx(
    tx: &rusqlite::Transaction<'_>,
    job: &JobListItem,
    now: &str,
    reason: &str,
) -> anyhow::Result<()> {
    tx.execute(
        r#"
INSERT INTO job_logs (job_id, ts, level, msg)
VALUES (?1, ?2, 'warn', ?3)
"#,
        params![
            &job.id,
            now,
            format!(
                "job terminated: reason={reason} (previous_status={})",
                job.status
            )
        ],
    )?;

    let mut summary = job.summary_json.clone();
    if !summary.is_object() {
        summary = serde_json::json!({});
    }
    if let Some(obj) = summary.as_object_mut() {
        obj.insert(
            "terminated".to_string(),
            serde_json::json!({
                "reason": reason,
                "at": now,
            }),
        );
    }

    let summary_json = serde_json::to_string(&summary)?;
    let is_terminal = matches!(
        job.status.as_str(),
        "success" | "failed" | "rolled_back" | "cancelled"
    );
    if is_terminal {
        tx.execute(
            r#"
UPDATE jobs
SET finished_at = ?2, summary_json = ?3
WHERE id = ?1
"#,
            params![&job.id, now, summary_json],
        )?;
    } else {
        tx.execute(
            r#"
UPDATE jobs
SET status = 'failed', finished_at = ?2, summary_json = ?3
WHERE id = ?1
"#,
            params![&job.id, now, summary_json],
        )?;
    }
    Ok(())
}

fn merge_summary_string_array(existing: &mut serde_json::Value, value: &serde_json::Value) -> bool {
    let Some(existing_items) = existing.as_array_mut() else {
        return false;
    };
    let Some(new_items) = value.as_array() else {
        return false;
    };

    let mut seen = existing_items
        .iter()
        .filter_map(|item| item.as_str().map(ToString::to_string))
        .collect::<std::collections::HashSet<_>>();
    for item in new_items {
        if let Some(item) = item.as_str() {
            if seen.insert(item.to_string()) {
                existing_items.push(serde_json::Value::String(item.to_string()));
            }
        } else if !existing_items.contains(item) {
            existing_items.push(item.clone());
        }
    }
    true
}

fn merge_job_summary_value(summary: &mut serde_json::Value, fields: &serde_json::Value) {
    if !summary.is_object() {
        *summary = serde_json::Value::Object(Default::default());
    }

    if let Some(summary_obj) = summary.as_object_mut()
        && let Some(fields_obj) = fields.as_object()
    {
        for (key, value) in fields_obj {
            if matches!(
                key.as_str(),
                "matchedServiceIds" | "reusedJobIds" | "deliveryIds" | "repos"
            ) && let Some(existing) = summary_obj.get_mut(key)
                && merge_summary_string_array(existing, value)
            {
                continue;
            }
            summary_obj.insert(key.clone(), value.clone());
        }
    }
}

pub(super) fn insert_job_tx(
    tx: &rusqlite::Transaction<'_>,
    job: &JobListItem,
) -> anyhow::Result<()> {
    tx.execute(
        r#"
INSERT INTO jobs (
  id,
  type,
  scope,
  stack_id,
  service_id,
  status,
  allow_arch_mismatch,
  backup_mode,
  created_by,
  reason,
  created_at,
  started_at,
  finished_at,
  summary_json
) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
"#,
        params![
            &job.id,
            job.r#type.as_str(),
            job.scope.as_str(),
            &job.stack_id,
            &job.service_id,
            &job.status,
            job.allow_arch_mismatch as i64,
            &job.backup_mode,
            &job.created_by,
            &job.reason,
            &job.created_at,
            &job.started_at,
            &job.finished_at,
            serde_json::to_string(&job.summary_json)?
        ],
    )?;
    replace_job_service_targets_tx(tx, &job.id, job.service_id.as_deref(), &job.summary_json)?;
    Ok(())
}

fn replace_job_service_targets_tx(
    tx: &rusqlite::Transaction<'_>,
    job_id: &str,
    direct_service_id: Option<&str>,
    summary: &serde_json::Value,
) -> anyhow::Result<()> {
    let mut service_ids = BTreeSet::new();
    if let Some(service_id) = direct_service_id.filter(|value| !value.is_empty()) {
        service_ids.insert(service_id.to_string());
    }
    if let Some(service_id) = summary.get("serviceId").and_then(serde_json::Value::as_str) {
        service_ids.insert(service_id.to_string());
    }
    if let Some(targets) = summary.get("targets").and_then(serde_json::Value::as_array) {
        for target in targets {
            if let Some(service_id) = target.get("serviceId").and_then(serde_json::Value::as_str) {
                service_ids.insert(service_id.to_string());
            }
        }
    }
    if let Some(target_ids) = summary
        .get("serviceIds")
        .and_then(serde_json::Value::as_array)
    {
        for service_id in target_ids.iter().filter_map(serde_json::Value::as_str) {
            service_ids.insert(service_id.to_string());
        }
    }

    let existing_ids = {
        let mut stmt =
            tx.prepare("SELECT service_id FROM job_service_targets WHERE job_id = ?1")?;
        stmt.query_map(params![job_id], |row| row.get::<_, String>(0))?
            .collect::<Result<Vec<_>, _>>()?
    };
    for service_id in existing_ids {
        if !service_ids.contains(&service_id) {
            tx.execute(
                "DELETE FROM job_service_targets WHERE job_id = ?1 AND service_id = ?2",
                params![job_id, service_id],
            )?;
        }
    }
    for service_id in service_ids {
        // Historical summaries can mention a service that has since been archived or removed.
        tx.execute(
            "INSERT OR IGNORE INTO job_service_targets (job_id, service_id) SELECT ?1, id FROM services WHERE id = ?2",
            params![job_id, service_id],
        )?;
    }
    Ok(())
}

impl ArchivedFilter {
    fn where_clause(self, column: &str) -> String {
        match self {
            Self::Exclude => format!("AND {column} = 0"),
            Self::Include => String::new(),
            Self::Only => format!("AND {column} = 1"),
        }
    }
}

impl Db {
    pub async fn open(path: &Path) -> anyhow::Result<Self> {
        let path = schema_path::ensure_parent_dir(path)?;
        let conn = Connection::open(path).await?;

        let db = Self {
            conn,
            slow_job_claim_warnings: Arc::new(Mutex::new(BTreeMap::new())),
            management_events: Arc::new(ManagementEventHub::new()),
        };
        db.init().await?;
        db.ensure_defaults().await?;
        db.optimize().await?;
        let cutoff = (time::OffsetDateTime::now_utc() - time::Duration::days(30))
            .format(&time::format_description::well_known::Rfc3339)
            .unwrap_or_default();
        let _ = db.delete_expired_service_lifecycle_events(&cutoff).await?;
        Ok(db)
    }

    pub fn management_events(&self) -> Arc<ManagementEventHub> {
        self.management_events.clone()
    }

    async fn call<R, F>(&self, f: F) -> anyhow::Result<R>
    where
        F: FnOnce(&mut rusqlite::Connection) -> anyhow::Result<R> + Send + 'static,
        R: Send + 'static,
    {
        self.conn
            .call(f)
            .await
            .map_err(|e| anyhow::anyhow!(e.to_string()))
    }

    async fn init(&self) -> anyhow::Result<()> {
        self.call(|conn| {
            conn.execute_batch(
                r#"
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 5000;
PRAGMA synchronous = NORMAL;
PRAGMA cache_size = -65536;
PRAGMA mmap_size = 268435456;
PRAGMA journal_size_limit = 67108864;
"#,
            )?;
            conn.execute_batch(schema::SCHEMA)?;
            Ok(())
        })
        .await?;
        self.migrate().await?;
        Ok(())
    }

    async fn migrate(&self) -> anyhow::Result<()> {
        self.call(|conn| {
            schema::migrate(conn)?;
            Ok(())
        })
        .await?;
        Ok(())
    }

    async fn ensure_defaults(&self) -> anyhow::Result<()> {
        self.call(schema::ensure_defaults).await?;
        Ok(())
    }
}
