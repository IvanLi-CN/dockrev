use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde::Serialize;
use serde_json::Value;

use crate::api::types::CleanupScanResponse;

#[derive(Debug)]
pub struct ApiError {
    status: StatusCode,
    code: &'static str,
    message: String,
    details: Value,
}

impl ApiError {
    pub fn auth_required() -> Self {
        Self::new(StatusCode::UNAUTHORIZED, "auth_required", "auth required")
    }

    /// The identity is known but is not an administrator. Distinct from `auth_required`, which
    /// means no acceptable identity at all.
    pub fn forbidden() -> Self {
        Self::new(StatusCode::FORBIDDEN, "forbidden", "forbidden")
    }

    pub fn unauthorized() -> Self {
        Self::new(StatusCode::UNAUTHORIZED, "unauthorized", "unauthorized")
    }

    pub fn invalid_argument(message: impl Into<String>) -> Self {
        Self::new(StatusCode::BAD_REQUEST, "invalid_argument", message)
    }

    pub fn invalid_jobs_cursor() -> Self {
        Self::new(
            StatusCode::BAD_REQUEST,
            "invalid_jobs_cursor",
            "invalid jobs cursor",
        )
    }

    pub fn not_found(message: impl Into<String>) -> Self {
        Self::new(StatusCode::NOT_FOUND, "not_found", message)
    }

    pub fn conflict(message: impl Into<String>) -> Self {
        Self::new(StatusCode::CONFLICT, "conflict", message)
    }

    pub fn cleanup_snapshot_stale(latest: CleanupScanResponse) -> Self {
        Self::new(
            StatusCode::CONFLICT,
            "cleanup_snapshot_stale",
            "Cleanup candidates changed since the last confirmation scan.",
        )
        .with_details(serde_json::json!({ "latest": latest }))
    }

    pub fn internal(message: impl Into<String>) -> Self {
        Self::new(StatusCode::INTERNAL_SERVER_ERROR, "internal", message)
    }

    pub fn compose_v2_required(compose_bin: &str, evidence: &str) -> Self {
        Self::new(
            StatusCode::SERVICE_UNAVAILABLE,
            "compose_v2_required",
            "Compose V2 is required for container operations.",
        )
        .with_details(serde_json::json!({
            "reason": "compose_v2_required",
            "composeBin": compose_bin,
            "evidence": evidence,
        }))
    }

    fn new(status: StatusCode, code: &'static str, message: impl Into<String>) -> Self {
        Self {
            status,
            code,
            message: message.into(),
            details: Value::Object(Default::default()),
        }
    }

    pub fn with_details(mut self, details: Value) -> Self {
        self.details = details;
        self
    }

    pub fn code(&self) -> &'static str {
        self.code
    }

    pub(crate) fn detail_str(&self, key: &str) -> Option<&str> {
        self.details.get(key).and_then(Value::as_str)
    }
}

#[derive(Serialize)]
struct ErrorEnvelope<'a> {
    error: ErrorBody<'a>,
}

#[derive(Serialize)]
struct ErrorBody<'a> {
    code: &'a str,
    message: &'a str,
    #[serde(skip_serializing_if = "Value::is_null")]
    details: &'a Value,
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let body = ErrorEnvelope {
            error: ErrorBody {
                code: self.code,
                message: &self.message,
                details: &self.details,
            },
        };
        (self.status, Json(body)).into_response()
    }
}
