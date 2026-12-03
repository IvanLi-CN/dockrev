use super::*;

pub(crate) async fn persist_job_progress(
    state: &Arc<AppState>,
    job_id: &str,
    progress: &JobProgress,
) -> anyhow::Result<()> {
    let progress_json = serde_json::to_value(progress)?;
    let event = crate::job_progress::event_value(job_id, progress)?;
    state
        .job_live_log_hub
        .publish_progress(job_id, progress.clone());
    state
        .db
        .set_job_progress_with_event(job_id, &progress_json, Some((&progress.updated_at, &event)))
        .await?;
    Ok(())
}
