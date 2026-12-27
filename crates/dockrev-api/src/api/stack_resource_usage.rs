use std::collections::{BTreeMap, BTreeSet};

use axum::{
    Json,
    extract::{Path, Query, State},
    http::{HeaderMap, HeaderName, HeaderValue, header},
    response::{
        IntoResponse,
        sse::{Event, Sse},
    },
};
use serde::Deserialize;
use serde_json::json;
use tokio::sync::{broadcast, mpsc, watch};
use tokio::time::MissedTickBehavior;

use super::*;
use crate::resource_usage::{self, RealtimeMessage};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct StackResourceHistoryQuery {
    window: Option<String>,
}

struct StackSseShutdownGuard(Option<watch::Sender<bool>>);

impl Drop for StackSseShutdownGuard {
    fn drop(&mut self) {
        if let Some(tx) = self.0.take() {
            let _ = tx.send(true);
        }
    }
}

pub(super) async fn get_stack_resource_usage_history(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(stack_id): Path<String>,
    Query(q): Query<StackResourceHistoryQuery>,
) -> Result<Json<StackResourceHistoryResponse>, ApiError> {
    let _user = require_user(&state, &headers).await?;
    let settings = state
        .db
        .get_resource_monitor_settings()
        .await
        .map_err(map_internal)?;
    if !settings.enabled {
        return Err(
            ApiError::conflict("resource monitor disabled").with_details(json!({
                "reason": "resource_monitor_disabled",
            })),
        );
    }
    let Some(stack) = state.db.get_stack(&stack_id).await.map_err(map_internal)? else {
        return Err(ApiError::not_found("stack not found"));
    };

    let window = q
        .window
        .unwrap_or_else(|| "1h".to_string())
        .trim()
        .to_string();
    let Some(window_seconds) = resource_usage::parse_window_to_seconds(&window) else {
        return Err(ApiError::invalid_argument(
            "window must be one of 3m/1h/24h/7d/30d",
        ));
    };

    let generated_at = time::OffsetDateTime::now_utc();
    let generated_at_label = generated_at
        .format(&time::format_description::well_known::Rfc3339)
        .map_err(|err| map_internal(err.into()))?;
    let stale_after_seconds =
        resource_usage::normalize_sample_interval_seconds(settings.sample_interval_seconds)
            .saturating_mul(2)
            .max(60);
    let missing = state
        .db
        .is_stack_missing(&stack_id)
        .await
        .map_err(map_internal)?;

    if missing {
        return Ok(Json(StackResourceHistoryResponse {
            stack_id,
            window,
            generated_at: generated_at_label,
            stale_after_seconds,
            missing: true,
            resolution_seconds: None,
            services: Vec::new(),
            samples: Vec::new(),
        }));
    }

    let since = (generated_at - time::Duration::seconds(window_seconds as i64))
        .format(&time::format_description::well_known::Rfc3339)
        .map_err(|err| map_internal(err.into()))?;
    let resolution_seconds = match window.as_str() {
        "24h" | "7d" => Some(crate::metrics_store::MINUTE_RESOLUTION_SECONDS),
        "30d" => Some(crate::metrics_store::FIVE_MINUTE_RESOLUTION_SECONDS),
        _ => None,
    };

    let mut services_out = Vec::new();
    let mut aligned = BTreeMap::<String, (ServiceResourceSample, Option<u64>)>::new();
    for service in stack
        .services
        .into_iter()
        .filter(|service| !service.archived.unwrap_or(false))
    {
        let history = state
            .metrics
            .history_since(&service.id, &since, resolution_seconds)
            .await
            .map_err(map_internal)?;
        let mut samples = history.samples;
        if resolution_seconds.is_none() {
            fill_raw_rates(&mut samples);
        }
        for sample in &samples {
            let entry = aligned
                .entry(sample.sampled_at.clone())
                .or_insert_with(|| (empty_aggregate_sample(&sample.sampled_at), None));
            accumulate_aggregate_sample(&mut entry.0, &mut entry.1, sample);
        }
        services_out.push(StackResourceHistoryService {
            service_id: service.id,
            service_name: service.name,
            samples,
        });
    }

    let samples = aligned
        .into_iter()
        .map(|(_, (mut aggregate, mem_limit))| {
            aggregate.mem_limit_bytes = mem_limit;
            aggregate
        })
        .collect();

    Ok(Json(StackResourceHistoryResponse {
        stack_id,
        window,
        generated_at: generated_at_label,
        stale_after_seconds,
        missing: false,
        resolution_seconds,
        services: services_out,
        samples,
    }))
}

pub(super) async fn stack_resource_usage_events(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(stack_id): Path<String>,
) -> Result<impl IntoResponse, ApiError> {
    let _user = require_user(&state, &headers).await?;
    let settings = state
        .db
        .get_resource_monitor_settings()
        .await
        .map_err(map_internal)?;
    if !settings.enabled {
        return Err(
            ApiError::conflict("resource monitor disabled").with_details(json!({
                "reason": "resource_monitor_disabled",
            })),
        );
    }
    let stale_after_seconds =
        resource_usage::normalize_sample_interval_seconds(settings.sample_interval_seconds)
            .saturating_mul(2)
            .max(60);

    let Some(stack) = state.db.get_stack(&stack_id).await.map_err(map_internal)? else {
        return Err(ApiError::not_found("stack not found"));
    };
    let missing = state
        .db
        .is_stack_missing(&stack_id)
        .await
        .map_err(map_internal)?;
    let service_entries = stack
        .services
        .into_iter()
        .filter(|service| !service.archived.unwrap_or(false))
        .map(|service| (service.id, service.name))
        .collect::<Vec<_>>();

    let early_error = if missing {
        Some("stack_missing")
    } else if stack.archived {
        Some("stack_archived")
    } else if service_entries.is_empty() {
        Some("stack_has_no_services")
    } else {
        None
    };

    let mut latest = BTreeMap::<String, Option<ServiceResourceSample>>::new();
    let mut errors = BTreeMap::<String, String>::new();
    let mut receiver = None;
    let mut shutdown_guard = None;

    if early_error.is_none() {
        let mut subscriptions = Vec::new();
        for (service_id, _) in &service_entries {
            subscriptions.push((
                service_id.clone(),
                state.resource_hub.subscribe(service_id).await,
            ));
        }
        for (service_id, _) in &service_entries {
            match state.resource_hub.sample_once(service_id).await {
                Ok(Some(sample)) => {
                    latest.insert(service_id.clone(), Some(sample));
                }
                Ok(None) => {
                    latest.insert(service_id.clone(), None);
                    errors.insert(service_id.clone(), "runtime_stats_unavailable".to_string());
                }
                Err(err) => {
                    latest.insert(service_id.clone(), None);
                    errors.insert(service_id.clone(), err.to_string());
                }
            }
        }

        let channel_capacity = service_entries.len().saturating_mul(4).clamp(16, 256);
        let (tx, rx) = mpsc::channel::<(String, RealtimeMessage)>(channel_capacity);
        let (shutdown_tx, shutdown_rx) = watch::channel(false);
        for (service_id, mut subscription) in subscriptions {
            let tx = tx.clone();
            let mut shutdown = shutdown_rx.clone();
            tokio::spawn(async move {
                loop {
                    tokio::select! {
                        _ = shutdown.changed() => break,
                        message = subscription.recv() => {
                            let message = match message {
                                Ok(message) => message,
                                Err(broadcast::error::RecvError::Lagged(_)) => {
                                    RealtimeMessage::Error("resource_usage_lagged".to_string())
                                }
                                Err(broadcast::error::RecvError::Closed) => break,
                            };
                            tokio::select! {
                                _ = shutdown.changed() => break,
                                sent = tx.send((service_id.clone(), message)) => {
                                    if sent.is_err() {
                                        break;
                                    }
                                }
                            }
                        }
                    }
                }
            });
        }
        drop(tx);
        receiver = Some(rx);
        shutdown_guard = Some(StackSseShutdownGuard(Some(shutdown_tx)));
    }

    let stream_stack_id = stack_id.clone();
    let stream = async_stream::stream! {
        let _shutdown_guard = shutdown_guard;
        let mut event_id: u64 = 0;
        yield Ok::<Event, Infallible>(Event::default().comment("keep-alive"));
        if let Some(error) = early_error {
            event_id = event_id.saturating_add(1);
            let data = json!({
                "stackId": stream_stack_id,
                "error": error,
            });
            yield Ok::<Event, Infallible>(
                Event::default()
                    .id(event_id.to_string())
                    .event("resource_usage_error")
                    .data(data.to_string()),
            );
            return;
        }

        let mut receiver = receiver.expect("stack resource receiver");
        let mut latest = latest;
        let mut errors = errors;
        let initial_sampled_at = now_rfc3339().unwrap_or_default();
        let initial_payload = build_live_payload(
            &stream_stack_id,
            &initial_sampled_at,
            &service_entries,
            &latest,
            &errors,
            LivePayloadOptions {
                emit_ids: None,
                restamp_samples: true,
                stale_after_seconds,
            },
        );
        event_id = event_id.saturating_add(1);
        if let Ok(data) = serde_json::to_string(&initial_payload) {
            yield Ok::<Event, Infallible>(
                Event::default()
                    .id(event_id.to_string())
                    .event("resource_usage_snapshot")
                    .data(data),
            );
        }

        let mut ticker = tokio::time::interval(Duration::from_secs(1));
        ticker.set_missed_tick_behavior(MissedTickBehavior::Skip);
        ticker.tick().await;
        let mut dirty = false;
        let mut changed_ids = BTreeSet::<String>::new();

        loop {
            tokio::select! {
                message = receiver.recv() => {
                    match message {
                        Some((service_id, RealtimeMessage::Tick(sample))) => {
                            latest.insert(service_id.clone(), Some(sample));
                            errors.remove(&service_id);
                            changed_ids.insert(service_id);
                            dirty = true;
                        }
                        Some((service_id, RealtimeMessage::Error(error))) => {
                            if error == "resource_monitor_disabled" {
                                event_id = event_id.saturating_add(1);
                                let data = json!({
                                    "stackId": stream_stack_id,
                                    "error": "resource_monitor_disabled",
                                });
                                yield Ok::<Event, Infallible>(
                                    Event::default()
                                        .id(event_id.to_string())
                                        .event("resource_usage_error")
                                        .data(data.to_string()),
                                );
                                break;
                            }
                            if error == "resource_usage_lagged" {
                                continue;
                            }
                            let error_changed = errors
                                .get(&service_id)
                                .is_none_or(|existing| existing != &error);
                            let had_sample = latest
                                .get(&service_id)
                                .is_some_and(|sample| sample.is_some());
                            latest.insert(service_id.clone(), None);
                            errors.insert(service_id.clone(), error);
                            if error_changed || had_sample {
                                changed_ids.insert(service_id);
                                dirty = true;
                            }
                        }
                        None => break,
                    }
                }
                _ = ticker.tick() => {
                    if !dirty {
                        continue;
                    }
                    dirty = false;
                    let sampled_at = now_rfc3339().unwrap_or_default();
                    let payload = build_live_payload(
                        &stream_stack_id,
                        &sampled_at,
                        &service_entries,
                        &latest,
                        &errors,
                        LivePayloadOptions {
                            emit_ids: Some(&changed_ids),
                            restamp_samples: false,
                            stale_after_seconds,
                        },
                    );
                    changed_ids.clear();
                    if payload.sample.is_some() || !payload.services.is_empty() {
                        event_id = event_id.saturating_add(1);
                        if let Ok(data) = serde_json::to_string(&payload) {
                            yield Ok::<Event, Infallible>(
                                Event::default()
                                    .id(event_id.to_string())
                                    .event("resource_usage_tick")
                                    .data(data),
                            );
                        }
                    } else if let Some(error) = errors.values().next() {
                        event_id = event_id.saturating_add(1);
                        let data = json!({
                            "stackId": stream_stack_id,
                            "error": error,
                        });
                        yield Ok::<Event, Infallible>(
                            Event::default()
                                .id(event_id.to_string())
                                .event("resource_usage_error")
                                .data(data.to_string()),
                        );
                    }
                }
            }
        }
    };

    let sse = Sse::new(stream).keep_alive(edge_proxy_safe_keepalive());
    let mut resp_headers = HeaderMap::new();
    resp_headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-cache"));
    resp_headers.insert(
        HeaderName::from_static("x-accel-buffering"),
        HeaderValue::from_static("no"),
    );

    Ok((resp_headers, sse))
}

struct LivePayloadOptions<'a> {
    emit_ids: Option<&'a BTreeSet<String>>,
    restamp_samples: bool,
    stale_after_seconds: u64,
}

fn build_live_payload(
    stack_id: &str,
    sampled_at: &str,
    service_entries: &[(String, String)],
    latest: &BTreeMap<String, Option<ServiceResourceSample>>,
    errors: &BTreeMap<String, String>,
    options: LivePayloadOptions<'_>,
) -> StackResourceLivePayload {
    let LivePayloadOptions {
        emit_ids,
        restamp_samples,
        stale_after_seconds,
    } = options;
    let mut services = Vec::with_capacity(service_entries.len());
    let mut present = Vec::new();
    for (service_id, service_name) in service_entries {
        let sample = latest.get(service_id).and_then(|sample| {
            let mut sample = sample.clone()?;
            if !sample_is_fresh(&sample, sampled_at, stale_after_seconds) {
                return None;
            }
            if restamp_samples {
                sample.sampled_at = sampled_at.to_string();
            }
            Some(sample)
        });
        if let Some(sample) = &sample {
            present.push(sample.clone());
        }
        if emit_ids.is_none_or(|ids| ids.contains(service_id)) {
            services.push(StackResourceLiveService {
                service_id: service_id.clone(),
                service_name: service_name.clone(),
                sample,
                error: errors.get(service_id).cloned(),
            });
        }
    }
    let sample = if present.is_empty() {
        None
    } else {
        Some(aggregate_samples(sampled_at, &present))
    };
    StackResourceLivePayload {
        stack_id: stack_id.to_string(),
        sampled_at: sampled_at.to_string(),
        sample,
        services,
        error: None,
    }
}

fn sample_is_fresh(
    sample: &ServiceResourceSample,
    sampled_at: &str,
    stale_after_seconds: u64,
) -> bool {
    let Ok(now) =
        time::OffsetDateTime::parse(sampled_at, &time::format_description::well_known::Rfc3339)
    else {
        return true;
    };
    let Ok(sample_at) = time::OffsetDateTime::parse(
        &sample.sampled_at,
        &time::format_description::well_known::Rfc3339,
    ) else {
        return true;
    };
    (now - sample_at).as_seconds_f64() <= stale_after_seconds as f64
}

fn fill_raw_rates(samples: &mut [ServiceResourceSample]) {
    let mut previous: Option<(time::OffsetDateTime, ServiceResourceSample)> = None;
    for sample in samples.iter_mut() {
        let Some(current_at) = time::OffsetDateTime::parse(
            &sample.sampled_at,
            &time::format_description::well_known::Rfc3339,
        )
        .ok() else {
            previous = None;
            continue;
        };
        if let Some((previous_at, previous_sample)) = previous.as_ref() {
            let seconds = (current_at - *previous_at).as_seconds_f64();
            if seconds > 0.0 {
                sample.net_rx_rate_bps = sample.net_rx_rate_bps.or_else(|| {
                    counter_rate(previous_sample.net_rx_bytes, sample.net_rx_bytes, seconds)
                });
                sample.net_tx_rate_bps = sample.net_tx_rate_bps.or_else(|| {
                    counter_rate(previous_sample.net_tx_bytes, sample.net_tx_bytes, seconds)
                });
                sample.block_read_rate_bps = sample.block_read_rate_bps.or_else(|| {
                    counter_rate(
                        previous_sample.block_read_bytes,
                        sample.block_read_bytes,
                        seconds,
                    )
                });
                sample.block_write_rate_bps = sample.block_write_rate_bps.or_else(|| {
                    counter_rate(
                        previous_sample.block_write_bytes,
                        sample.block_write_bytes,
                        seconds,
                    )
                });
            }
        }
        previous = Some((current_at, sample.clone()));
    }
}

fn counter_rate(previous: Option<u64>, next: Option<u64>, seconds: f64) -> Option<f64> {
    let (Some(previous), Some(next)) = (previous, next) else {
        return None;
    };
    if next < previous || !seconds.is_finite() || seconds <= 0.0 {
        return None;
    }
    Some((next - previous) as f64 / seconds)
}

fn add_opt_u64(target: &mut Option<u64>, value: Option<u64>) {
    if let Some(value) = value {
        *target = Some(target.unwrap_or(0).saturating_add(value));
    }
}

fn add_opt_f64(target: &mut Option<f64>, value: Option<f64>) {
    if let Some(value) = value
        && value.is_finite()
    {
        *target = Some(target.unwrap_or(0.0) + value);
    }
}

fn empty_aggregate_sample(sampled_at: &str) -> ServiceResourceSample {
    ServiceResourceSample {
        sampled_at: sampled_at.to_string(),
        cpu_percent: 0.0,
        mem_used_bytes: None,
        mem_limit_bytes: None,
        net_rx_bytes: None,
        net_tx_bytes: None,
        net_rx_rate_bps: None,
        net_tx_rate_bps: None,
        block_read_bytes: None,
        block_write_bytes: None,
        block_read_rate_bps: None,
        block_write_rate_bps: None,
        pids: None,
        container_count: 0,
    }
}

fn accumulate_aggregate_sample(
    aggregate: &mut ServiceResourceSample,
    mem_limit: &mut Option<u64>,
    sample: &ServiceResourceSample,
) {
    aggregate.cpu_percent += sample.cpu_percent;
    aggregate.container_count = aggregate
        .container_count
        .saturating_add(sample.container_count);
    add_opt_u64(&mut aggregate.mem_used_bytes, sample.mem_used_bytes);
    if let Some(limit) = sample.mem_limit_bytes
        && limit > 0
    {
        add_opt_u64(mem_limit, Some(limit));
    }
    add_opt_u64(&mut aggregate.net_rx_bytes, sample.net_rx_bytes);
    add_opt_u64(&mut aggregate.net_tx_bytes, sample.net_tx_bytes);
    add_opt_f64(&mut aggregate.net_rx_rate_bps, sample.net_rx_rate_bps);
    add_opt_f64(&mut aggregate.net_tx_rate_bps, sample.net_tx_rate_bps);
    add_opt_u64(&mut aggregate.block_read_bytes, sample.block_read_bytes);
    add_opt_u64(&mut aggregate.block_write_bytes, sample.block_write_bytes);
    add_opt_f64(
        &mut aggregate.block_read_rate_bps,
        sample.block_read_rate_bps,
    );
    add_opt_f64(
        &mut aggregate.block_write_rate_bps,
        sample.block_write_rate_bps,
    );
    add_opt_u64(&mut aggregate.pids, sample.pids);
}

fn aggregate_samples(sampled_at: &str, samples: &[ServiceResourceSample]) -> ServiceResourceSample {
    let mut aggregate = empty_aggregate_sample(sampled_at);
    let mut mem_limit = None;
    for sample in samples {
        accumulate_aggregate_sample(&mut aggregate, &mut mem_limit, sample);
    }
    aggregate.mem_limit_bytes = mem_limit;
    aggregate
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample(sampled_at: &str, cpu_percent: f64) -> ServiceResourceSample {
        ServiceResourceSample {
            sampled_at: sampled_at.to_string(),
            cpu_percent,
            mem_used_bytes: None,
            mem_limit_bytes: None,
            net_rx_bytes: None,
            net_tx_bytes: None,
            net_rx_rate_bps: None,
            net_tx_rate_bps: None,
            block_read_bytes: None,
            block_write_bytes: None,
            block_read_rate_bps: None,
            block_write_rate_bps: None,
            pids: None,
            container_count: 1,
        }
    }

    #[test]
    fn build_live_payload_keeps_sample_timestamps_and_emits_only_changed_services() {
        let entries = vec![
            ("web".to_string(), "web".to_string()),
            ("worker".to_string(), "worker".to_string()),
        ];
        let mut latest = BTreeMap::new();
        latest.insert(
            "web".to_string(),
            Some(sample("2026-12-23T12:00:00Z", 10.0)),
        );
        latest.insert(
            "worker".to_string(),
            Some(sample("2026-12-23T12:00:01Z", 20.0)),
        );
        let errors = BTreeMap::new();
        let mut emit_ids = BTreeSet::new();
        emit_ids.insert("worker".to_string());

        let payload = build_live_payload(
            "stack",
            "2026-12-23T12:00:02Z",
            &entries,
            &latest,
            &errors,
            LivePayloadOptions {
                emit_ids: Some(&emit_ids),
                restamp_samples: false,
                stale_after_seconds: 60,
            },
        );
        assert_eq!(payload.services.len(), 1);
        assert_eq!(payload.services[0].service_id, "worker");
        assert_eq!(
            payload.services[0].sample.as_ref().unwrap().sampled_at,
            "2026-12-23T12:00:01Z"
        );
        assert_eq!(payload.sample.as_ref().unwrap().container_count, 2);
    }

    #[test]
    fn build_live_payload_drops_stale_samples() {
        let entries = vec![("web".to_string(), "web".to_string())];
        let mut latest = BTreeMap::new();
        latest.insert(
            "web".to_string(),
            Some(sample("2026-12-23T12:00:00Z", 10.0)),
        );
        let errors = BTreeMap::new();
        let payload = build_live_payload(
            "stack",
            "2026-12-23T12:03:00Z",
            &entries,
            &latest,
            &errors,
            LivePayloadOptions {
                emit_ids: None,
                restamp_samples: false,
                stale_after_seconds: 60,
            },
        );
        assert!(payload.services[0].sample.is_none());
        assert!(payload.sample.is_none());
    }

    #[test]
    fn build_live_payload_checks_freshness_before_restamping_snapshot_samples() {
        let entries = vec![("web".to_string(), "web".to_string())];
        let mut latest = BTreeMap::new();
        latest.insert(
            "web".to_string(),
            Some(sample("2026-12-23T12:00:00Z", 10.0)),
        );
        let errors = BTreeMap::new();
        let payload = build_live_payload(
            "stack",
            "2026-12-23T12:03:00Z",
            &entries,
            &latest,
            &errors,
            LivePayloadOptions {
                emit_ids: None,
                restamp_samples: true,
                stale_after_seconds: 60,
            },
        );
        assert!(payload.services[0].sample.is_none());
        assert!(payload.sample.is_none());
    }

    #[test]
    fn build_live_payload_keeps_per_service_errors_and_aggregates_healthy_samples() {
        let entries = vec![
            ("web".to_string(), "web".to_string()),
            ("worker".to_string(), "worker".to_string()),
        ];
        let mut latest = BTreeMap::new();
        latest.insert(
            "web".to_string(),
            Some(sample("2026-12-23T12:00:00Z", 10.0)),
        );
        latest.insert("worker".to_string(), None);
        let mut errors = BTreeMap::new();
        errors.insert(
            "worker".to_string(),
            "runtime_stats_unavailable".to_string(),
        );
        let mut emit_ids = BTreeSet::new();
        emit_ids.insert("worker".to_string());

        let payload = build_live_payload(
            "stack",
            "2026-12-23T12:00:02Z",
            &entries,
            &latest,
            &errors,
            LivePayloadOptions {
                emit_ids: Some(&emit_ids),
                restamp_samples: false,
                stale_after_seconds: 60,
            },
        );
        assert_eq!(payload.services.len(), 1);
        assert_eq!(payload.services[0].service_id, "worker");
        assert!(payload.services[0].sample.is_none());
        assert_eq!(
            payload.services[0].error.as_deref(),
            Some("runtime_stats_unavailable")
        );
        let aggregate = payload.sample.as_ref().unwrap();
        assert_eq!(aggregate.cpu_percent, 10.0);
        assert_eq!(aggregate.container_count, 1);
    }
}
