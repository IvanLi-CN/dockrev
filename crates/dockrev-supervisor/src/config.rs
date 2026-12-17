use std::path::PathBuf;

use axum::http::HeaderName;

use dockrev_common::auth::AuthScheme;

#[derive(Clone, Debug)]
pub struct Config {
    pub http_addr: String,
    pub base_path: String,

    pub auth_forward_header_name: HeaderName,
    pub auth_group_header_name: HeaderName,
    pub auth_allowed_user: Option<String>,
    pub auth_allowed_group: Option<String>,
    pub auth_allow_anonymous_in_dev: bool,
    pub auth_scheme: AuthScheme,
    pub auth_oidc_issuer: Option<String>,
    pub auth_db_path: PathBuf,

    pub target_image_repo: String,
    pub target_container_id: Option<String>,

    pub target_compose_project: Option<String>,
    pub target_compose_service: Option<String>,
    pub target_compose_files: Vec<String>,

    pub docker_bin: String,
    pub docker_host: Option<String>,
    pub compose_bin: String,

    pub state_path: PathBuf,
}

impl Config {
    pub fn from_env() -> anyhow::Result<Self> {
        let http_addr = std::env::var("DOCKREV_SUPERVISOR_HTTP_ADDR")
            .unwrap_or_else(|_| "0.0.0.0:50884".to_string());

        let base_path = std::env::var("DOCKREV_SUPERVISOR_BASE_PATH")
            .unwrap_or_else(|_| "/supervisor".to_string());
        let base_path = normalize_base_path(&base_path)?;

        let auth_forward_header_name = header_name_from_value(
            std::env::var("DOCKREV_AUTH_FORWARD_HEADER_NAME")
                .ok()
                .as_deref(),
            "DOCKREV_AUTH_FORWARD_HEADER_NAME",
            "X-Forwarded-User",
        )?;
        let auth_group_header_name = header_name_from_value(
            std::env::var("DOCKREV_AUTH_GROUP_HEADER_NAME")
                .ok()
                .as_deref(),
            "DOCKREV_AUTH_GROUP_HEADER_NAME",
            "Remote-Groups",
        )?;

        let auth_allowed_user = std::env::var("DOCKREV_AUTH_ALLOWED_USER")
            .ok()
            .and_then(non_empty);
        let auth_allowed_group = std::env::var("DOCKREV_AUTH_ALLOWED_GROUP")
            .ok()
            .and_then(non_empty);
        let auth_allow_anonymous_in_dev = std::env::var("DOCKREV_AUTH_ALLOW_ANONYMOUS_IN_DEV")
            .ok()
            .and_then(|v| parse_bool(&v))
            .unwrap_or(false);

        let auth_scheme = match std::env::var("DOCKREV_AUTH_MODE") {
            Ok(raw) => raw
                .trim()
                .parse::<AuthScheme>()
                .map_err(anyhow::Error::msg)?,
            Err(_) => {
                return Err(anyhow::anyhow!(dockrev_common::auth::missing_mode_message()));
            }
        };
        let auth_oidc_issuer = std::env::var("DOCKREV_AUTH_OIDC_ISSUER")
            .ok()
            .and_then(non_empty);
        // Session validation reads the same database the API writes; it never calls the API, which
        // is restarting exactly when this console must stay reachable.
        let auth_db_path_env = std::env::var("DOCKREV_DB_PATH").ok().and_then(non_empty);
        validate_oidc_startup(
            auth_scheme,
            auth_allowed_user.as_deref(),
            auth_allowed_group.as_deref(),
            auth_oidc_issuer.as_deref(),
            auth_db_path_env.as_deref(),
        )?;
        let auth_db_path = auth_db_path_env
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("./data/dockrev.sqlite3"));

        let target_image_repo = std::env::var("DOCKREV_SUPERVISOR_TARGET_IMAGE_REPO")
            .unwrap_or_else(|_| "ghcr.io/ivanli-cn/dockrev".to_string());
        let target_container_id = std::env::var("DOCKREV_SUPERVISOR_TARGET_CONTAINER_ID")
            .ok()
            .and_then(non_empty);

        let target_compose_project = std::env::var("DOCKREV_SUPERVISOR_TARGET_COMPOSE_PROJECT")
            .ok()
            .and_then(non_empty);
        let target_compose_service = std::env::var("DOCKREV_SUPERVISOR_TARGET_COMPOSE_SERVICE")
            .ok()
            .and_then(non_empty);
        let target_compose_files_raw = std::env::var("DOCKREV_SUPERVISOR_TARGET_COMPOSE_FILES")
            .ok()
            .and_then(non_empty);
        let target_compose_files = target_compose_files_raw
            .as_deref()
            .map(parse_csv_paths)
            .unwrap_or_default();

        let docker_bin =
            std::env::var("DOCKREV_SUPERVISOR_DOCKER_BIN").unwrap_or_else(|_| "docker".to_string());
        let docker_host = std::env::var("DOCKREV_SUPERVISOR_DOCKER_HOST")
            .ok()
            .and_then(non_empty);
        let compose_bin = std::env::var("DOCKREV_SUPERVISOR_COMPOSE_BIN")
            .unwrap_or_else(|_| "docker-compose".to_string());

        let state_path = match std::env::var("DOCKREV_SUPERVISOR_STATE_PATH") {
            Ok(value) => {
                let path = PathBuf::from(value);
                if !path.is_absolute() {
                    return Err(anyhow::anyhow!(
                        "DOCKREV_SUPERVISOR_STATE_PATH must be absolute"
                    ));
                }
                let parent = path.parent().ok_or_else(|| {
                    anyhow::anyhow!("DOCKREV_SUPERVISOR_STATE_PATH must have a parent")
                })?;
                if !parent.is_dir() {
                    return Err(anyhow::anyhow!(
                        "DOCKREV_SUPERVISOR_STATE_PATH parent must be a directory: {}",
                        parent.display()
                    ));
                }
                std::fs::read_dir(parent).map_err(|error| {
                    anyhow::anyhow!(
                        "DOCKREV_SUPERVISOR_STATE_PATH parent is not readable: {} ({error})",
                        parent.display()
                    )
                })?;
                path
            }
            Err(_) => PathBuf::from("./data/supervisor/self-upgrade.json"),
        };

        Ok(Self {
            http_addr,
            base_path,
            auth_forward_header_name,
            auth_group_header_name,
            auth_allowed_user,
            auth_allowed_group,
            auth_allow_anonymous_in_dev,
            auth_scheme,
            auth_oidc_issuer,
            auth_db_path,
            target_image_repo,
            target_container_id,
            target_compose_project,
            target_compose_service,
            target_compose_files,
            docker_bin,
            docker_host,
            compose_bin,
            state_path,
        })
    }
}

fn non_empty(v: String) -> Option<String> {
    let trimmed = v.trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_string())
    }
}

fn parse_csv_paths(input: &str) -> Vec<String> {
    input
        .split(',')
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .collect()
}

fn parse_bool(input: &str) -> Option<bool> {
    match input.trim().to_ascii_lowercase().as_str() {
        "1" | "true" | "yes" | "y" | "on" => Some(true),
        "0" | "false" | "no" | "n" | "off" => Some(false),
        _ => None,
    }
}

fn normalize_base_path(input: &str) -> anyhow::Result<String> {
    let t = input.trim();
    if t.is_empty() {
        return Err(anyhow::anyhow!(
            "DOCKREV_SUPERVISOR_BASE_PATH must not be empty"
        ));
    }
    if !t.starts_with('/') {
        return Err(anyhow::anyhow!(
            "DOCKREV_SUPERVISOR_BASE_PATH must start with '/'"
        ));
    }
    let out = t.trim_end_matches('/');
    if out.is_empty() {
        return Err(anyhow::anyhow!(
            "DOCKREV_SUPERVISOR_BASE_PATH must not be '/'"
        ));
    }
    Ok(out.to_string())
}

/// A header name follows the same rule as every other auth variable: an empty value is not a value.
/// An env file that carries `VAR=` must fall back to the default instead of failing at startup.
fn header_name_from_value(
    raw: Option<&str>,
    name: &str,
    default: &str,
) -> anyhow::Result<HeaderName> {
    raw.map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or(default)
        .parse::<HeaderName>()
        .map_err(|error| anyhow::anyhow!("{name} must be an HTTP header name: {error}"))
}

/// Refuses the shapes in which the console would start healthy and then refuse every validated
/// session: no allowlist to decide against, no issuer to match the stored session against, and no
/// database declared to read the sessions from.
fn validate_oidc_startup(
    scheme: AuthScheme,
    allowed_user: Option<&str>,
    allowed_group: Option<&str>,
    issuer: Option<&str>,
    database: Option<&str>,
) -> anyhow::Result<()> {
    if scheme != AuthScheme::Oidc {
        return Ok(());
    }
    if allowed_user.is_none() && allowed_group.is_none() {
        return Err(anyhow::anyhow!(
            "DOCKREV_AUTH_MODE=oidc requires DOCKREV_AUTH_ALLOWED_USER or DOCKREV_AUTH_ALLOWED_GROUP"
        ));
    }
    if issuer.is_none() {
        return Err(anyhow::anyhow!(
            "DOCKREV_AUTH_MODE=oidc requires DOCKREV_AUTH_OIDC_ISSUER so stored login sessions can be matched"
        ));
    }
    if database.is_none() {
        return Err(anyhow::anyhow!(
            "DOCKREV_AUTH_MODE=oidc requires DOCKREV_DB_PATH: the default path inside this container is not the database the API writes"
        ));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{AuthScheme, non_empty, validate_oidc_startup};

    #[test]
    fn non_empty_trims_whitespace() {
        assert_eq!(non_empty("  alice  ".to_string()).as_deref(), Some("alice"));
        assert_eq!(non_empty("   ".to_string()), None);
    }

    #[test]
    fn an_empty_header_name_falls_back_to_the_default() {
        let empty = super::header_name_from_value(
            Some(""),
            "DOCKREV_AUTH_FORWARD_HEADER_NAME",
            "X-Forwarded-User",
        )
        .unwrap();
        assert_eq!(empty, "x-forwarded-user");
        let blank = super::header_name_from_value(
            Some("   "),
            "DOCKREV_AUTH_FORWARD_HEADER_NAME",
            "X-Forwarded-User",
        )
        .unwrap();
        assert_eq!(blank, "x-forwarded-user");
        let custom = super::header_name_from_value(
            Some("Remote-User"),
            "DOCKREV_AUTH_FORWARD_HEADER_NAME",
            "X-Forwarded-User",
        )
        .unwrap();
        assert_eq!(custom, "remote-user");
        let invalid = super::header_name_from_value(
            Some("bad header"),
            "DOCKREV_AUTH_FORWARD_HEADER_NAME",
            "X-Forwarded-User",
        )
        .unwrap_err()
        .to_string();
        assert!(invalid.contains("DOCKREV_AUTH_FORWARD_HEADER_NAME"));
    }

    #[test]
    fn oidc_startup_requires_an_allowlist_the_issuer_and_the_database() {
        let issuer = Some("https://idp.test");
        let database = Some("/data/dockrev.sqlite3");
        let missing_allowlist =
            validate_oidc_startup(AuthScheme::Oidc, None, None, issuer, database).unwrap_err();
        assert!(missing_allowlist.to_string().contains("ALLOWED_USER"));

        let missing_issuer =
            validate_oidc_startup(AuthScheme::Oidc, Some("alice"), None, None, database)
                .unwrap_err();
        assert!(missing_issuer.to_string().contains("OIDC_ISSUER"));

        // A path that is merely defaulted can point at a database the API never writes, so the
        // console would answer every validated session with an internal error.
        let missing_database =
            validate_oidc_startup(AuthScheme::Oidc, Some("alice"), None, issuer, None).unwrap_err();
        assert!(missing_database.to_string().contains("DOCKREV_DB_PATH"));

        validate_oidc_startup(AuthScheme::Oidc, Some("alice"), None, issuer, database).unwrap();
        validate_oidc_startup(AuthScheme::Oidc, None, Some("ops"), issuer, database).unwrap();
    }

    #[test]
    fn forward_and_public_start_without_any_oidc_configuration() {
        for scheme in [AuthScheme::Forward, AuthScheme::Public] {
            validate_oidc_startup(scheme, None, None, None, None).unwrap();
        }
    }
}
