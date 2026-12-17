use axum::http::{HeaderMap, HeaderName};

use crate::config::{AuthScheme, Config};

pub const LOGIN_PATH: &str = "/api/auth/login";
pub const LOGOUT_PATH: &str = "/api/auth/logout";

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum AuthzMatchKind {
    User,
    Group,
    AnonymousDev,
    Public,
}

/// The identity facts one request produced, independent of where they came from.
///
/// Forward Auth reads them from trusted headers, OIDC from the Dockrev login session, and public
/// mode produces none at all. The allowlist comparison is identical for every source.
#[derive(Clone, Debug, Default)]
pub struct IdentityAssertion {
    pub user: Option<String>,
    pub groups: Vec<String>,
    pub avatar_url: Option<String>,
    /// Whether an identity provider proved the visitor, even when the claims it sent carry no
    /// username and no group. A session row proves that; a request header does not.
    pub confirmed: bool,
}

impl IdentityAssertion {
    pub fn from_headers(config: &Config, headers: &HeaderMap) -> Self {
        Self {
            user: read_header_value(headers, &config.auth_forward_header_name),
            groups: read_groups(headers, &config.auth_group_header_name),
            avatar_url: read_avatar_url(headers),
            confirmed: false,
        }
    }

    pub fn is_empty(&self) -> bool {
        self.user.is_none() && self.groups.is_empty()
    }
}

#[derive(Clone, Debug)]
pub struct RequestAuth {
    pub principal: String,
    pub user: Option<String>,
    pub groups: Vec<String>,
    pub avatar_url: Option<String>,
    pub matched_by: AuthzMatchKind,
}

/// The two conclusions Dockrev distinguishes: no acceptable identity (401) and an identity that is
/// not an administrator (403). Both make every feature unavailable.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AuthzConclusion {
    Unauthorized,
    Forbidden,
}

#[derive(Clone, Debug)]
pub struct AuthzFailure {
    pub conclusion: AuthzConclusion,
    pub reason: &'static str,
    pub message: &'static str,
    pub current_user: Option<String>,
    pub current_groups: Vec<String>,
    pub avatar_url: Option<String>,
}

#[derive(Clone, Debug)]
pub struct AuthzConfigView {
    pub scheme: &'static str,
    pub forward_header_name: String,
    pub group_header_name: String,
    pub allow_anonymous_in_dev: bool,
    pub allowed_user_masked: Option<String>,
    pub allowed_group_masked: Option<String>,
    pub authorization_mode: &'static str,
    pub login_url: Option<String>,
    pub logout_url: Option<String>,
    pub identity_provider_issuer: Option<String>,
}

/// Decides whether an identity assertion may use Dockrev.
///
/// The three schemes differ only in where the assertion comes from; the comparison below is shared
/// so that "allowed" cannot mean two different things in one deployment.
pub fn authorize(
    config: &Config,
    assertion: &IdentityAssertion,
) -> Result<RequestAuth, AuthzFailure> {
    if config.auth_scheme == AuthScheme::Public {
        return Ok(public_request());
    }

    let allowlist_configured =
        config.auth_allowed_user.is_some() || config.auth_allowed_group.is_some();

    if let Some(current_user) = assertion.user.clone()
        && config.auth_allowed_user.as_deref() == Some(current_user.as_str())
    {
        return Ok(RequestAuth {
            principal: current_user.clone(),
            user: Some(current_user),
            groups: assertion.groups.clone(),
            avatar_url: assertion.avatar_url.clone(),
            matched_by: AuthzMatchKind::User,
        });
    }

    if let Some(allowed_group) = config.auth_allowed_group.as_deref()
        && assertion.groups.iter().any(|group| group == allowed_group)
    {
        return Ok(RequestAuth {
            principal: assertion
                .user
                .clone()
                .unwrap_or_else(|| format!("group:{allowed_group}")),
            user: assertion.user.clone(),
            groups: assertion.groups.clone(),
            avatar_url: assertion.avatar_url.clone(),
            matched_by: AuthzMatchKind::Group,
        });
    }

    let failure =
        |conclusion: AuthzConclusion, reason: &'static str, message: &'static str| AuthzFailure {
            conclusion,
            reason,
            message,
            current_user: assertion.user.clone(),
            current_groups: assertion.groups.clone(),
            avatar_url: assertion.avatar_url.clone(),
        };

    // The dev bypass is a Forward Auth escape hatch only. Public mode already answers above, and an
    // OIDC deployment has no trusted headers to be anonymous with.
    if config.auth_scheme == AuthScheme::Forward
        && config.auth_allow_anonymous_in_dev
        && !allowlist_configured
    {
        return Ok(RequestAuth {
            principal: assertion
                .user
                .clone()
                .unwrap_or_else(|| "anonymous".to_string()),
            user: assertion.user.clone(),
            groups: assertion.groups.clone(),
            avatar_url: assertion.avatar_url.clone(),
            matched_by: AuthzMatchKind::AnonymousDev,
        });
    }

    if !allowlist_configured {
        return Err(failure(
            AuthzConclusion::Unauthorized,
            "authz_config_missing",
            "authorization target is not configured",
        ));
    }

    // A header-less request asserted nothing at all. A session that the identity provider minted
    // asserted who the visitor is, even when the claims carry neither a username nor a group, so
    // that case belongs to the forbidden conclusion below.
    if assertion.is_empty() && !assertion.confirmed {
        return Err(failure(
            AuthzConclusion::Unauthorized,
            "identity_missing",
            match config.auth_scheme {
                AuthScheme::Oidc => "login session is missing or expired",
                _ => "forward auth identity is missing",
            },
        ));
    }

    let message = if assertion.is_empty() {
        "the signed-in identity carries no username or group claim"
    } else if config.auth_scheme == AuthScheme::Oidc {
        "signed-in identity is not an administrator"
    } else {
        "forward auth identity is not an administrator"
    };
    Err(failure(
        AuthzConclusion::Forbidden,
        "authz_not_administrator",
        message,
    ))
}

pub fn public_request() -> RequestAuth {
    RequestAuth {
        principal: "public".to_string(),
        user: None,
        groups: Vec::new(),
        avatar_url: None,
        matched_by: AuthzMatchKind::Public,
    }
}

pub fn config_view(config: &Config) -> AuthzConfigView {
    let oidc = (config.auth_scheme == AuthScheme::Oidc)
        .then_some(config.auth_oidc.as_ref())
        .flatten();
    AuthzConfigView {
        scheme: config.auth_scheme.as_str(),
        forward_header_name: config.auth_forward_header_name.to_string(),
        group_header_name: config.auth_group_header_name.to_string(),
        allow_anonymous_in_dev: config.auth_allow_anonymous_in_dev
            && config.auth_scheme == AuthScheme::Forward,
        allowed_user_masked: mask_value(config.auth_allowed_user.as_deref()),
        allowed_group_masked: mask_value(config.auth_allowed_group.as_deref()),
        authorization_mode: authorization_mode(config),
        login_url: oidc.map(|_| LOGIN_PATH.to_string()),
        logout_url: oidc.map(|_| LOGOUT_PATH.to_string()),
        identity_provider_issuer: oidc.map(|oidc| oidc.issuer.clone()),
    }
}

fn authorization_mode(config: &Config) -> &'static str {
    if config.auth_scheme == AuthScheme::Public {
        return "public_mode";
    }
    match (
        config.auth_allowed_user.is_some(),
        config.auth_allowed_group.is_some(),
    ) {
        (true, true) => "user_or_group",
        (true, false) => "user_only",
        (false, true) => "group_only",
        (false, false) => "unconfigured",
    }
}

pub fn mask_value(input: Option<&str>) -> Option<String> {
    let value = input?.trim();
    if value.is_empty() {
        return None;
    }
    let chars: Vec<char> = value.chars().collect();
    if chars.len() <= 2 {
        return Some("**".to_string());
    }
    if chars.len() <= 4 {
        let first = chars.first().copied().unwrap_or('*');
        let last = chars.last().copied().unwrap_or('*');
        return Some(format!("{first}**{last}"));
    }
    let prefix: String = chars.iter().take(2).collect();
    let suffix: String = chars
        .iter()
        .rev()
        .take(2)
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .collect();
    Some(format!("{prefix}***{suffix}"))
}

pub fn mask_list(values: &[String]) -> Vec<String> {
    values
        .iter()
        .filter_map(|value| mask_value(Some(value)))
        .collect()
}

fn read_header_value(headers: &HeaderMap, name: &HeaderName) -> Option<String> {
    headers
        .get(name)
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToString::to_string)
}

fn read_avatar_url(headers: &HeaderMap) -> Option<String> {
    [
        "x-forwarded-user-avatar",
        "x-forwarded-user-picture",
        "x-auth-request-user-avatar",
        "x-auth-request-user-picture",
        "x-forwarded-avatar",
    ]
    .iter()
    .find_map(|name| {
        let header_name = HeaderName::from_static(name);
        read_header_value(headers, &header_name).and_then(normalize_avatar_url)
    })
}

fn normalize_avatar_url(value: String) -> Option<String> {
    let trimmed = value.trim();
    if trimmed.is_empty() || trimmed.len() > 2048 || trimmed.chars().any(char::is_control) {
        return None;
    }

    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with("https://")
        || lower.starts_with("http://")
        || (trimmed.starts_with('/') && !trimmed.starts_with("//"))
    {
        return Some(trimmed.to_string());
    }
    None
}

fn read_groups(headers: &HeaderMap, name: &HeaderName) -> Vec<String> {
    let Some(raw) = read_header_value(headers, name) else {
        return Vec::new();
    };
    raw.split(',')
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToString::to_string)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn config(scheme: AuthScheme) -> Config {
        Config {
            app_effective_version: "0.1.0".to_string(),
            http_addr: "127.0.0.1:0".to_string(),
            db_path: PathBuf::from(":memory:"),
            managed_override_dir: PathBuf::from("/tmp/dockrev-managed-overrides"),
            supervisor_state_path: None,
            metrics_db_path: PathBuf::from("/tmp/dockrev-authz-test-metrics.sqlite3"),
            docker_config_path: None,
            compose_bin: "docker-compose".to_string(),
            auth_forward_header_name: "X-Forwarded-User".parse().unwrap(),
            auth_group_header_name: "Remote-Groups".parse().unwrap(),
            auth_allowed_user: None,
            auth_allowed_group: None,
            auth_allow_anonymous_in_dev: false,
            auth_scheme: scheme,
            auth_oidc: None,
            self_upgrade_url: "/supervisor/".to_string(),
            dockrev_image_repo: "ghcr.io/ivanli-cn/dockrev".to_string(),
            webhook_secret: None,
            host_platform: None,
            discovery_interval_seconds: 60,
            discovery_max_actions: 200,
            runtime_scan_interval_seconds: 600,
            deploy_check_local_command_timeout_seconds: 12,
            registry_per_host_concurrency: crate::config::FIXED_REGISTRY_PER_HOST_CONCURRENCY,
            registry_retry_max_attempts: 3,
            registry_retry_base_ms: 250,
            registry_retry_max_ms: 2000,
            registry_rate_limit_cooldown_seconds: 21600,
            update_idempotent_retry_max_attempts: 3,
            update_idempotent_retry_base_ms: 300,
            update_idempotent_retry_max_ms: 3000,
        }
    }

    fn forward_headers(user: &str, groups: Option<&str>) -> HeaderMap {
        let mut headers = HeaderMap::new();
        headers.insert("X-Forwarded-User", user.parse().unwrap());
        if let Some(groups) = groups {
            headers.insert("Remote-Groups", groups.parse().unwrap());
        }
        headers
    }

    fn assertion(config: &Config, headers: &HeaderMap) -> IdentityAssertion {
        IdentityAssertion::from_headers(config, headers)
    }

    #[test]
    fn authorizes_matching_user() {
        let mut config = config(AuthScheme::Forward);
        config.auth_allowed_user = Some("alice".to_string());
        let mut headers = forward_headers("alice", None);
        headers.insert(
            "X-Auth-Request-User-Avatar",
            "https://example.test/avatar/alice.png".parse().unwrap(),
        );

        let auth = authorize(&config, &assertion(&config, &headers)).unwrap();
        assert_eq!(auth.principal, "alice");
        assert_eq!(auth.user.as_deref(), Some("alice"));
        assert_eq!(
            auth.avatar_url.as_deref(),
            Some("https://example.test/avatar/alice.png")
        );
        assert_eq!(auth.matched_by, AuthzMatchKind::User);
    }

    #[test]
    fn ignores_unsafe_avatar_header_values() {
        let mut config = config(AuthScheme::Forward);
        config.auth_allowed_user = Some("alice".to_string());
        let mut headers = forward_headers("alice", None);
        headers.insert(
            "X-Forwarded-User-Avatar",
            "javascript:alert(1)".parse().unwrap(),
        );

        let auth = authorize(&config, &assertion(&config, &headers)).unwrap();
        assert_eq!(auth.avatar_url, None);
    }

    #[test]
    fn authorizes_matching_group() {
        let mut config = config(AuthScheme::Forward);
        config.auth_allowed_group = Some("ops".to_string());
        let headers = forward_headers("nobody", Some("dev, ops"));

        let auth = authorize(&config, &assertion(&config, &headers)).unwrap();
        assert_eq!(auth.principal, "nobody");
        assert_eq!(auth.groups, vec!["dev".to_string(), "ops".to_string()]);
        assert_eq!(auth.matched_by, AuthzMatchKind::Group);
    }

    #[test]
    fn authorizes_when_user_or_group_matches() {
        let mut config = config(AuthScheme::Forward);
        config.auth_allowed_user = Some("alice".to_string());
        config.auth_allowed_group = Some("ops".to_string());
        let headers = forward_headers("bob", Some("ops, qa"));

        let auth = authorize(&config, &assertion(&config, &headers)).unwrap();
        assert_eq!(auth.principal, "bob");
        assert_eq!(auth.user.as_deref(), Some("bob"));
        assert_eq!(auth.matched_by, AuthzMatchKind::Group);
    }

    #[test]
    fn rejects_missing_targets_when_dev_bypass_disabled() {
        let config = config(AuthScheme::Forward);
        let headers = HeaderMap::new();

        let err = authorize(&config, &assertion(&config, &headers)).unwrap_err();
        assert_eq!(err.reason, "authz_config_missing");
        assert_eq!(err.conclusion, AuthzConclusion::Unauthorized);
    }

    #[test]
    fn allows_anonymous_in_dev() {
        let mut config = config(AuthScheme::Forward);
        config.auth_allow_anonymous_in_dev = true;
        let headers = HeaderMap::new();

        let auth = authorize(&config, &assertion(&config, &headers)).unwrap();
        assert_eq!(auth.principal, "anonymous");
        assert_eq!(auth.user, None);
        assert_eq!(auth.matched_by, AuthzMatchKind::AnonymousDev);
    }

    #[test]
    fn dev_bypass_is_ignored_outside_forward_mode() {
        for scheme in [AuthScheme::Oidc, AuthScheme::Public] {
            let mut config = config(scheme);
            config.auth_allow_anonymous_in_dev = true;
            let headers = HeaderMap::new();

            let result = authorize(&config, &assertion(&config, &headers));
            match scheme {
                AuthScheme::Public => {
                    assert_eq!(result.unwrap().matched_by, AuthzMatchKind::Public);
                }
                _ => {
                    let err = result.unwrap_err();
                    assert_eq!(err.reason, "authz_config_missing");
                }
            }
        }
    }

    #[test]
    fn mismatching_identity_is_forbidden_rather_than_unauthorized() {
        let mut config = config(AuthScheme::Forward);
        config.auth_allowed_user = Some("alice".to_string());
        let headers = forward_headers("mallory", None);

        let err = authorize(&config, &assertion(&config, &headers)).unwrap_err();
        assert_eq!(err.conclusion, AuthzConclusion::Forbidden);
        assert_eq!(err.reason, "authz_not_administrator");
    }

    #[test]
    fn missing_session_is_unauthorized_in_oidc_mode() {
        let mut config = config(AuthScheme::Oidc);
        config.auth_allowed_user = Some("alice".to_string());

        let err = authorize(&config, &IdentityAssertion::default()).unwrap_err();
        assert_eq!(err.conclusion, AuthzConclusion::Unauthorized);
        assert_eq!(err.reason, "identity_missing");
        assert_eq!(err.message, "login session is missing or expired");
    }

    #[test]
    fn claimless_session_is_forbidden_rather_than_unauthorized() {
        let mut config = config(AuthScheme::Oidc);
        config.auth_allowed_user = Some("alice".to_string());
        let confirmed = IdentityAssertion {
            confirmed: true,
            ..IdentityAssertion::default()
        };

        let err = authorize(&config, &confirmed).unwrap_err();
        assert_eq!(err.conclusion, AuthzConclusion::Forbidden);
        assert_eq!(err.reason, "authz_not_administrator");
    }

    #[test]
    fn public_mode_authorizes_everything_without_identity() {
        let config = config(AuthScheme::Public);
        let auth = authorize(&config, &IdentityAssertion::default()).unwrap();
        assert_eq!(auth.principal, "public");
        assert_eq!(auth.user, None);
        assert_eq!(auth.matched_by, AuthzMatchKind::Public);
        assert_eq!(config_view(&config).authorization_mode, "public_mode");
    }

    #[test]
    fn config_view_reports_specific_authorization_mode() {
        let mut config = config(AuthScheme::Forward);
        assert_eq!(config_view(&config).authorization_mode, "unconfigured");
        assert_eq!(config_view(&config).scheme, "forward");
        assert_eq!(config_view(&config).login_url, None);

        config.auth_allowed_user = Some("alice".to_string());
        assert_eq!(config_view(&config).authorization_mode, "user_only");

        config.auth_allowed_group = Some("ops".to_string());
        assert_eq!(config_view(&config).authorization_mode, "user_or_group");

        config.auth_allowed_user = None;
        assert_eq!(config_view(&config).authorization_mode, "group_only");
    }

    #[test]
    fn config_view_exposes_login_routes_only_for_oidc() {
        let mut config = config(AuthScheme::Oidc);
        config.auth_oidc = Some(crate::config::OidcConfig {
            issuer: "https://idp.example.test".to_string(),
            client_id: "dockrev".to_string(),
            client_secret: "secret".to_string(),
            redirect_url: "https://dockrev.example.test/api/auth/callback".to_string(),
            user_claim: "preferred_username".to_string(),
            groups_claim: "groups".to_string(),
            request_groups_scope: false,
        });

        let view = config_view(&config);
        assert_eq!(view.scheme, "oidc");
        assert_eq!(view.login_url.as_deref(), Some(LOGIN_PATH));
        assert_eq!(view.logout_url.as_deref(), Some(LOGOUT_PATH));
        assert_eq!(
            view.identity_provider_issuer.as_deref(),
            Some("https://idp.example.test")
        );
        assert!(!view.allow_anonymous_in_dev);
    }
}
