use anyhow::Context as _;

use crate::api::types::JobProgress;

pub(crate) fn event_value(
    job_id: &str,
    progress: &JobProgress,
) -> anyhow::Result<serde_json::Value> {
    let mut event = serde_json::json!({
        "type": "job_progress",
        "jobId": job_id,
        "ts": progress.updated_at,
        "phase": progress.phase,
        "message": progress.message,
        "current": progress.current,
        "total": progress.total,
        "percent": progress.percent,
        "plannedCurrent": progress.planned_current,
        "plannedTotal": progress.planned_total,
        "plannedPercent": progress.planned_percent,
        "currentTarget": progress.current_target,
        "updatedAt": progress.updated_at,
    });
    if let Some(download) = progress.download.as_ref() {
        event["download"] =
            serde_json::to_value(download).context("serialize progress download")?;
    }
    if let Some(backup) = progress.backup.as_ref() {
        event["backup"] = serde_json::to_value(backup).context("serialize progress backup")?;
    }
    Ok(event)
}
