use super::*;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceResourceSample {
    pub sampled_at: String,
    pub cpu_percent: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mem_used_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mem_limit_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub net_rx_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub net_tx_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub net_rx_rate_bps: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub net_tx_rate_bps: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub block_read_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub block_write_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub block_read_rate_bps: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub block_write_rate_bps: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pids: Option<u64>,
    pub container_count: u32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceResourceHistoryResponse {
    pub service_id: String,
    pub window: String,
    pub samples: Vec<ServiceResourceSample>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub resolution_seconds: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub peaks: Option<Vec<crate::metrics_store::ServiceResourcePeak>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lifecycle: Option<ServiceLifecycleProjection>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceResourceOverviewItem {
    pub service_id: String,
    pub sampled_at: Option<String>,
    pub cpu_percent: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mem_used_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mem_limit_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub net_rx_rate_bps: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub net_tx_rate_bps: Option<f64>,
    pub stale: bool,
    pub sample_count: u32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceResourceOverviewResponse {
    pub enabled: bool,
    pub window: String,
    pub generated_at: String,
    pub stale_after_seconds: u64,
    pub services: Vec<ServiceResourceOverviewItem>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StackResourceHistoryService {
    pub service_id: String,
    pub service_name: String,
    pub samples: Vec<ServiceResourceSample>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StackResourceHistoryResponse {
    pub stack_id: String,
    pub window: String,
    pub generated_at: String,
    pub stale_after_seconds: u64,
    pub missing: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub resolution_seconds: Option<u32>,
    pub services: Vec<StackResourceHistoryService>,
    pub samples: Vec<ServiceResourceSample>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StackResourceLiveService {
    pub service_id: String,
    pub service_name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sample: Option<ServiceResourceSample>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StackResourceLivePayload {
    pub stack_id: String,
    pub sampled_at: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sample: Option<ServiceResourceSample>,
    pub services: Vec<StackResourceLiveService>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HomepageNavItem {
    pub stack_id: String,
    pub stack_name: String,
    pub service_id: String,
    pub service_name: String,
    pub image_ref: String,
    pub image_tag: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image_digest: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image_resolved_tag: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image_resolved_tags: Option<Vec<String>>,
    pub is_dockrev: bool,
    pub homepage: ServiceHomepage,
    pub candidate: Option<Candidate>,
    pub ignore: Option<IgnoreMatch>,
    pub version_inference: Option<VersionInferenceState>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub candidate_settlement: Option<CandidateSettlement>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub candidate_hydration: Option<CandidateHydrationDiagnostic>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub auto_update: Option<AutoUpdateProjection>,
    pub new_version_discovery_count: Option<u32>,
    pub settings: ServiceSettings,
    pub archived: Option<bool>,
    pub resource: ServiceResourceOverviewItem,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HomepageNavResponse {
    pub generated_at: String,
    pub last_check_at: Option<String>,
    pub resource_summary: ServiceResourceOverviewResponse,
    pub items: Vec<HomepageNavItem>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PublicNavigationConclusion {
    Unauthorized,
    Forbidden,
    Administrator,
    PublicMode,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PublicNavigationViewer {
    pub conclusion: PublicNavigationConclusion,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub display_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub avatar_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub login_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub logout_url: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PublicNavigationEntry {
    pub name: String,
    pub description: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    pub href: String,
    pub status: ServiceLifecycleState,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PublicNavigationCategory {
    pub name: String,
    pub entries: Vec<PublicNavigationEntry>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PublicNavigationResponse {
    pub generated_at: String,
    pub viewer: PublicNavigationViewer,
    pub categories: Vec<PublicNavigationCategory>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeployCheckReportResponse {
    pub overall: DeployCheckOverall,
    pub generated_at: String,
    pub checks: Vec<DeployCheckItem>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub server_boot_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub report_boot_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub report_revision: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub startup_status: Option<DeployCheckStartupStatus>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub startup_failure_key: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub operation_impacts: Vec<DeployCheckOperationImpact>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum DeployCheckReportStatus {
    Pending,
    Ready,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeployCheckReportEnvelope {
    pub status: DeployCheckReportStatus,
    #[serde(default)]
    pub refreshing: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub retry_after_ms: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_error: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub report: Option<DeployCheckReportResponse>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeployCheckOverall {
    pub result: DeployCheckResult,
    pub blocking_check_ids: Vec<String>,
    pub summary: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum DeployCheckResult {
    Pass,
    Fail,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum DeployCheckStartupStatus {
    Pass,
    Fail,
    Settled,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeployCheckOperationImpact {
    pub check_id: String,
    pub scope: String,
    #[serde(default)]
    pub object_ids: Vec<String>,
    pub operations: Vec<String>,
    pub reason: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum DeployCheckStatus {
    Pass,
    Fail,
    Na,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum DeployCheckNaReason {
    DisabledBySwitch,
    MissingPrerequisite,
    NotApplicable,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum DeployCheckGroup {
    Core,
    Feature,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeployCheckItem {
    pub id: String,
    pub title: String,
    pub group: DeployCheckGroup,
    pub required: bool,
    pub status: DeployCheckStatus,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub na_reason: Option<DeployCheckNaReason>,
    pub summary: String,
    pub impact: String,
    pub evidence: String,
    pub recommendation: String,
}

#[derive(Clone, Debug)]
pub struct DeployWelcomeSettings {
    pub never_auto_open: bool,
    pub updated_at: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeployWelcomeResponse {
    pub never_auto_open: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub updated_at: Option<String>,
}

impl From<DeployWelcomeSettings> for DeployWelcomeResponse {
    fn from(input: DeployWelcomeSettings) -> Self {
        Self {
            never_auto_open: input.never_auto_open,
            updated_at: input.updated_at,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutDeployWelcomeRequest {
    pub never_auto_open: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutDeployWelcomeResponse {
    pub ok: bool,
    pub never_auto_open: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub updated_at: Option<String>,
}
