use std::{
    collections::BTreeMap,
    sync::Arc,
    time::{Duration, Instant},
};

use axum::{Json, extract::State, http::HeaderMap};
use time::format_description::well_known::Rfc3339;
use tokio::sync::{Mutex, RwLock};

use crate::{
    authz::{self, AuthzConclusion, AuthzMatchKind},
    error::ApiError,
    state::AppState,
};

use super::{
    current_assertion, map_internal,
    services::normalize_homepage_href,
    types::{
        PublicNavigationCategory, PublicNavigationConclusion, PublicNavigationEntry,
        PublicNavigationResponse, PublicNavigationViewer, ServiceLifecycleState,
    },
};

const PUBLIC_NAVIGATION_CACHE_TTL: Duration = Duration::from_secs(15);

pub(crate) struct PublicNavigationCache {
    ttl: Duration,
    state: RwLock<Option<(Instant, Vec<PublicNavigationCategory>)>>,
    refresh: Mutex<()>,
}

impl Default for PublicNavigationCache {
    fn default() -> Self {
        Self::with_ttl(PUBLIC_NAVIGATION_CACHE_TTL)
    }
}

impl PublicNavigationCache {
    pub(crate) fn with_ttl(ttl: Duration) -> Self {
        Self {
            ttl,
            state: RwLock::new(None),
            refresh: Mutex::new(()),
        }
    }

    pub(crate) async fn categories(
        &self,
        state: &Arc<AppState>,
    ) -> Result<Vec<PublicNavigationCategory>, ApiError> {
        let cached = self.state.read().await.clone();
        if let Some((loaded_at, categories)) = &cached
            && loaded_at.elapsed() < self.ttl
        {
            return Ok(categories.clone());
        }

        let _refresh_guard = match self.refresh.try_lock() {
            Ok(guard) => guard,
            Err(_) => {
                // A refresh is already in flight: serve the previous snapshot rather than
                // queueing behind a full stack-by-stack lifecycle read.
                if let Some((_, categories)) = cached {
                    return Ok(categories);
                }
                let guard = self.refresh.lock().await;
                let cached = self.state.read().await.clone();
                if let Some((loaded_at, categories)) = &cached
                    && loaded_at.elapsed() < self.ttl
                {
                    drop(guard);
                    return Ok(categories.clone());
                }
                let categories = load_public_navigation_categories(state).await?;
                *self.state.write().await = Some((Instant::now(), categories.clone()));
                drop(guard);
                return Ok(categories);
            }
        };

        let cached = self.state.read().await.clone();
        if let Some((loaded_at, categories)) = &cached
            && loaded_at.elapsed() < self.ttl
        {
            return Ok(categories.clone());
        }
        let categories = load_public_navigation_categories(state).await?;
        *self.state.write().await = Some((Instant::now(), categories.clone()));
        Ok(categories)
    }
}

pub(super) async fn get_public_navigation(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<PublicNavigationResponse>, ApiError> {
    let generated_at = time::OffsetDateTime::now_utc()
        .format(&Rfc3339)
        .map_err(|error| map_internal(error.into()))?;
    let viewer = resolve_viewer(&state, &headers).await?;
    let categories = state.public_navigation.categories(&state).await?;

    Ok(Json(PublicNavigationResponse {
        generated_at,
        viewer,
        categories,
    }))
}

async fn load_public_navigation_categories(
    state: &Arc<AppState>,
) -> Result<Vec<PublicNavigationCategory>, ApiError> {
    let rows = state
        .operational_reads
        .list_public_navigation_services()
        .await
        .map_err(map_internal)?;

    let mut rows_by_stack = BTreeMap::new();
    for row in rows {
        if row
            .homepage
            .as_ref()
            .is_none_or(|homepage| homepage.public != Some(true))
        {
            continue;
        }
        rows_by_stack
            .entry(row.stack_id.clone())
            .or_insert_with(Vec::new)
            .push(row);
    }

    let mut categories = BTreeMap::<String, Vec<PublicNavigationEntry>>::new();
    for (stack_id, rows) in rows_by_stack {
        let Some(stack) = state.db.get_stack(&stack_id).await.map_err(map_internal)? else {
            continue;
        };
        if stack.archived
            || state
                .db
                .is_stack_missing(&stack_id)
                .await
                .map_err(map_internal)?
        {
            continue;
        }
        let snapshot = state
            .lifecycle_snapshots
            .read(state, &stack, &stack.services)
            .await;
        for row in rows {
            let Some(homepage) = row.homepage.as_ref() else {
                continue;
            };
            let Some(href) = homepage.href.as_deref().and_then(normalize_homepage_href) else {
                continue;
            };
            let category = homepage
                .group
                .as_deref()
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .unwrap_or("未分类")
                .to_string();
            let display_name = homepage
                .name
                .as_deref()
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .unwrap_or(row.service_name.as_str())
                .to_string();
            let description = homepage
                .description
                .as_deref()
                .map(str::trim)
                .unwrap_or("")
                .to_string();
            let icon = homepage
                .icon
                .as_deref()
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .map(ToOwned::to_owned);
            let status = snapshot
                .states
                .get(&row.service_name)
                .cloned()
                .unwrap_or(ServiceLifecycleState::Unknown);
            categories
                .entry(category)
                .or_default()
                .push(PublicNavigationEntry {
                    name: display_name,
                    description,
                    icon,
                    href,
                    status,
                });
        }
    }

    let categories = categories
        .into_iter()
        .filter_map(|(name, mut entries)| {
            entries.sort_by(|left, right| {
                left.name
                    .cmp(&right.name)
                    .then_with(|| left.href.cmp(&right.href))
            });
            (!entries.is_empty()).then_some(PublicNavigationCategory { name, entries })
        })
        .collect();

    Ok(categories)
}

async fn resolve_viewer(
    state: &AppState,
    headers: &HeaderMap,
) -> Result<PublicNavigationViewer, ApiError> {
    let view = authz::config_view(&state.config);
    let assertion = current_assertion(state, headers).await?;
    match authz::authorize(&state.config, &assertion) {
        Ok(auth) => {
            if auth.matched_by == AuthzMatchKind::Public {
                Ok(PublicNavigationViewer {
                    conclusion: PublicNavigationConclusion::PublicMode,
                    display_name: None,
                    avatar_url: None,
                    login_url: None,
                    logout_url: None,
                })
            } else {
                Ok(PublicNavigationViewer {
                    conclusion: PublicNavigationConclusion::Administrator,
                    display_name: Some(auth.user.clone().unwrap_or_else(|| auth.principal.clone())),
                    avatar_url: auth.avatar_url,
                    login_url: None,
                    logout_url: view.logout_url,
                })
            }
        }
        Err(failure) => match failure.conclusion {
            AuthzConclusion::Unauthorized => Ok(PublicNavigationViewer {
                conclusion: PublicNavigationConclusion::Unauthorized,
                display_name: None,
                avatar_url: None,
                login_url: view.login_url,
                logout_url: None,
            }),
            AuthzConclusion::Forbidden => Ok(PublicNavigationViewer {
                conclusion: PublicNavigationConclusion::Forbidden,
                display_name: failure.current_user,
                avatar_url: failure.avatar_url,
                login_url: view.login_url,
                logout_url: view.logout_url,
            }),
        },
    }
}
