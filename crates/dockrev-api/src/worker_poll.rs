use std::time::Duration;

pub(crate) fn idle_poll_delay(base_ms: u64) -> Duration {
    let jitter_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|elapsed| u64::from(elapsed.subsec_millis()) % 250)
        .unwrap_or(0);
    Duration::from_millis(base_ms + jitter_ms)
}
