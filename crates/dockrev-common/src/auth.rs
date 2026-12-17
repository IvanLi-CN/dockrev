//! The single authentication scheme a deployment declares.
//!
//! Both binaries read `DOCKREV_AUTH_MODE`, so the accepted values and their meaning live here
//! instead of being spelled twice.

use std::str::FromStr;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AuthScheme {
    Forward,
    Oidc,
    Public,
}

pub const AUTH_MODE_ENV: &str = "DOCKREV_AUTH_MODE";

impl AuthScheme {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Forward => "forward",
            Self::Oidc => "oidc",
            Self::Public => "public",
        }
    }
}

impl FromStr for AuthScheme {
    type Err = String;

    fn from_str(raw: &str) -> Result<Self, Self::Err> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "forward" => Ok(Self::Forward),
            "oidc" => Ok(Self::Oidc),
            "public" => Ok(Self::Public),
            "" => Err(format!(
                "{AUTH_MODE_ENV} must be set to one of: forward, oidc, public"
            )),
            other => Err(format!(
                "{AUTH_MODE_ENV} has invalid value '{other}'; expected one of: forward, oidc, public"
            )),
        }
    }
}

/// The message an absent declaration must produce.
///
/// Both binaries read the same variable and the upgrade case is the common one, so the text that
/// tells an operator to declare what they already had lives beside the values it names.
pub fn missing_mode_message() -> String {
    format!(
        "{AUTH_MODE_ENV} must be set to one of: forward, oidc, public (an existing deployment that relied on the implicit Forward Auth path should set {AUTH_MODE_ENV}=forward)"
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_every_scheme_case_insensitively() {
        assert_eq!("forward".parse::<AuthScheme>(), Ok(AuthScheme::Forward));
        assert_eq!(" OIDC ".parse::<AuthScheme>(), Ok(AuthScheme::Oidc));
        assert_eq!("Public".parse::<AuthScheme>(), Ok(AuthScheme::Public));
    }

    #[test]
    fn rejects_unknown_or_empty_scheme() {
        let unknown = "proxy".parse::<AuthScheme>().unwrap_err();
        assert!(unknown.contains("invalid value 'proxy'"));
        assert!(unknown.contains("forward, oidc, public"));
        assert!("   ".parse::<AuthScheme>().is_err());
    }

    #[test]
    fn round_trips_through_as_str() {
        for scheme in [AuthScheme::Forward, AuthScheme::Oidc, AuthScheme::Public] {
            assert_eq!(scheme.as_str().parse::<AuthScheme>(), Ok(scheme));
        }
    }
}
