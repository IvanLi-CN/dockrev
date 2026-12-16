use super::*;

fn deserialize_optional_nullable_string<'de, D>(
    deserializer: D,
) -> Result<Option<Option<String>>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    Option::<String>::deserialize(deserializer).map(Some)
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsResponse {
    pub backup: BackupSettingsResponse,
    pub resource_monitor: ResourceMonitorSettings,
    pub schedules: SchedulesSettings,
    pub release_notes: ReleaseNotesSettingsResponse,
    pub auth: AuthSettings,
    pub instance: InstanceSettings,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstanceSettings {
    #[serde(default)]
    pub public_base_url: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthSettings {
    pub scheme: String,
    pub forward_header_name: String,
    pub group_header_name: String,
    pub allow_anonymous_in_dev: bool,
    pub authorization_mode: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub allowed_user_masked: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub allowed_group_masked: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub current_user: Option<String>,
    #[serde(default)]
    pub current_groups: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub avatar_url: Option<String>,
    pub matched_by: String,
    pub login_url: Option<String>,
    pub logout_url: Option<String>,
    pub identity_provider_issuer: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleItemSettings {
    pub enabled: bool,
    pub cron: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SchedulesSettings {
    pub update_check: ScheduleItemSettings,
    pub ghcr_webhook_audit: ScheduleItemSettings,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutSchedulesSettings {
    #[serde(default)]
    pub update_check: Option<ScheduleItemSettings>,
    #[serde(default)]
    pub ghcr_webhook_audit: Option<ScheduleItemSettings>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutSettingsRequest {
    pub backup: PutBackupSettings,
    #[serde(default)]
    pub resource_monitor: Option<PutResourceMonitorSettings>,
    #[serde(default)]
    pub schedules: Option<PutSchedulesSettings>,
    #[serde(default)]
    pub release_notes: Option<PutReleaseNotesSettings>,
    pub instance: Option<PutInstanceSettings>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutInstanceSettings {
    /// When present, updates the stored public base url. `null` (or empty string) clears it.
    #[serde(default, deserialize_with = "deserialize_optional_nullable_string")]
    pub public_base_url: Option<Option<String>>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupSettings {
    pub enabled: bool,
    pub require_success: bool,
    pub base_dir: String,
    pub skip_targets_over_bytes: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupSettingsResponse {
    pub enabled: bool,
    pub require_success: bool,
    pub base_dir: String,
    pub skip_targets_over_bytes: u64,
    pub storage: crate::backup_storage::BackupStorageInfo,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PutBackupSettings {
    pub enabled: bool,
    pub require_success: bool,
    pub skip_targets_over_bytes: u64,
    #[serde(default)]
    pub base_dir: Option<serde_json::Value>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResourceMonitorSettings {
    pub enabled: bool,
    pub sample_interval_seconds: u64,
    pub retention_days: u32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutResourceMonitorSettings {
    pub enabled: bool,
    pub sample_interval_seconds: u64,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ReleaseNotesView {
    Original,
    Translated,
    #[default]
    Smart,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ReleaseNotesProvider {
    #[default]
    GitHub,
    OctoRill,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReleaseNotesSettings {
    pub provider: ReleaseNotesProvider,
    pub octo_rill: OctoRillReleaseNotesSettings,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OctoRillReleaseNotesSettings {
    pub enabled: bool,
    pub api_base_url: Option<String>,
    pub api_key: Option<String>,
    pub default_view: ReleaseNotesView,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReleaseNotesSettingsResponse {
    pub provider: ReleaseNotesProvider,
    pub octo_rill: OctoRillReleaseNotesSettingsResponse,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OctoRillReleaseNotesSettingsResponse {
    pub enabled: bool,
    pub api_base_url: Option<String>,
    pub api_key_masked: Option<String>,
    pub default_view: ReleaseNotesView,
}

impl From<ReleaseNotesSettings> for ReleaseNotesSettingsResponse {
    fn from(value: ReleaseNotesSettings) -> Self {
        Self {
            provider: value.provider,
            octo_rill: OctoRillReleaseNotesSettingsResponse {
                enabled: value.octo_rill.enabled,
                api_base_url: value.octo_rill.api_base_url,
                api_key_masked: mask_to_bullets(value.octo_rill.api_key.as_deref()),
                default_view: value.octo_rill.default_view,
            },
        }
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutReleaseNotesSettings {
    #[serde(default)]
    pub provider: Option<ReleaseNotesProvider>,
    #[serde(default)]
    pub octo_rill: Option<PutOctoRillReleaseNotesSettings>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutOctoRillReleaseNotesSettings {
    #[serde(default)]
    pub enabled: Option<bool>,
    #[serde(default, deserialize_with = "deserialize_optional_nullable_string")]
    pub api_base_url: Option<Option<String>>,
    #[serde(default, deserialize_with = "deserialize_optional_nullable_string")]
    pub api_key: Option<Option<String>>,
    #[serde(default)]
    pub default_view: Option<ReleaseNotesView>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutSettingsResponse {
    pub ok: bool,
}
