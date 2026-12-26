import type {
  HomepageNavResponse,
  JobDetail,
  JobListItem,
  PublicNavigationEntry,
  PublicNavigationResponse,
  PublicNavigationViewer,
  ServiceGitHubRepoRef,
  ServiceRollbackTargetResponse,
  StackDetail,
  StackSettings,
} from '../../api'
import { isDockrevImageRef } from '../../runtimeConfig'
import { serviceRowStatus } from '../../updateStatus'
import { isCleanupMockScenario, type CleanupMockScenario, type CleanupMockRuntimeState } from '../cleanupMockData'
import { mockAuthzRejection } from './authz'
import { handleCleanupRoutes } from './handlers/cleanup'
import type { MockRouteContext } from './context'
import { mockVersionResponse } from '../../demo/versionEndpoints'
import { DEMO_PUBLIC_NAVIGATION } from './demoPublicNavigation'
import { buildMockDiscoveryTimeline as buildMockDiscoveryTimelineResponse } from './discoveryTimeline'
import { buildFixture } from './fixturesMisc'
import { RUNNING_JOB_ID } from './fixturesQueues'
import { buildMockGitHubReleasesDataset, buildMockGitHubReleasesResponse } from './githubReleases'
import { handleGhcrRoutes } from './handlers/ghcr'
import { handleJobStateRoutes } from './handlers/jobState'
import { handleServiceLifecycleRoute } from './handlers/serviceLifecycle'
import { handleServiceStateRoutes } from './handlers/serviceState'
import { handleStackResourceRoutes } from './handlers/stackResource'
import { handleStackRecordRoutes } from './handlers/stackRecord'
import {
  cloneFixture,
  buildMockDigestTagData,
  normalizeDigestValue,
  resolveMockEventSourcePollInterval,
  seedIgnoreSequence,
  seedJobSequence,
} from './installHelpers'
import { formatMockManagementCursor, parseMockManagementCursor } from './managementEventCursor'
import { applyRollbackTargetRaceAfterUpdate, maybeServeRollbackTargetRaceResponse, type RollbackTargetRaceState } from './rollbackRace'
import type { DockrevApiScenario, DockrevMockApiOptions } from './shared'
import {
  MockEventSource,
  buildResourceHistorySamples,
  type Fixture,
  type MockServiceLogEventGateState,
  getBoolean,
  getString,
  isRecord,
  json,
  makeMockDebug,
  nowIso,
  parseJsonBody,
  realFetch,
  summarizeVersionInferenceRows,
  type VersionInferenceOverviewMock,
} from './shared'
export function installDockrevMockApi(
  scenario: DockrevApiScenario,
  options: DockrevMockApiOptions = {},
) {
  const apiRouteAttempts = new Map<string, number>()
  const state = scenario === 'error' ? null : cloneFixture(options.initialFixture ?? buildFixture(scenario))
  const cleanupScenario: CleanupMockScenario | null =
    options.cleanupScenario ?? (isCleanupMockScenario(scenario) ? scenario : null)
  if (state) {
    if (options.jobsOverride) {
      state.jobs = options.jobsOverride
      state.jobById = Object.fromEntries(
        options.jobsOverride.map((job) => [
          job.id,
          { ...job, logs: [], logsLastId: 0 } satisfies JobDetail,
        ]),
      )
    }
    for (const stack of Object.values(state.stackById)) {
      stack.services = stack.services.map((service) => {
        const override = options.serviceOverridesById?.[service.id]
        if (!override) return service
        const nextService = { ...service, ...override }
        state.serviceSettingsById[service.id] = nextService.settings
        return nextService
      })
    }
    if (options.serviceTagSuggestionsById) {
      state.serviceTagSuggestionsById = {
        ...state.serviceTagSuggestionsById,
        ...options.serviceTagSuggestionsById,
      }
    }
    if (options.serviceBackupRecordsById) {
      state.serviceBackupRecordsById = { ...state.serviceBackupRecordsById, ...options.serviceBackupRecordsById }
    }
    if (options.serviceBackupTargetsById) {
      state.serviceBackupTargetsById = { ...state.serviceBackupTargetsById, ...options.serviceBackupTargetsById }
    }
    if (options.serviceLogsByServiceId) {
      state.serviceLogsByServiceId = {
        ...state.serviceLogsByServiceId,
        ...options.serviceLogsByServiceId,
      }
    }
    if (options.deployCheckReportOverride) {
      state.deployCheckReport = {
        ...state.deployCheckReport,
        ...options.deployCheckReportOverride,
      }
    }
    if (options.deployWelcomeOverride) {
      state.deployWelcome = {
        ...state.deployWelcome,
        ...options.deployWelcomeOverride,
      }
    }
  }
  let lastSerializedState = state ? JSON.stringify(state) : null
  const persistState = () => {
    if (!state || !options.onStateChange) return
    const nextSerializedState = JSON.stringify(state)
    if (nextSerializedState === lastSerializedState) return
    lastSerializedState = nextSerializedState
    options.onStateChange(cloneFixture(state))
  }
  if (state && options.onStateChange) {
    options.onStateChange(cloneFixture(state))
  }
  const initialJobSeq = seedJobSequence(state)
  const ignoreSeqRef = { value: seedIgnoreSequence(state) }
  const jobSeqRef = { value: initialJobSeq }
  const digestSnapshotPendingAttempts = new Map<string, number>()
  const forcedDigestSnapshotPendingAttempts = new Map<string, number>()
  const jobsEventsSeqRef = { value: 4_000 + initialJobSeq }
  const managementEventsSeqRef = { value: 0 }
  const managementEventsGeneration = 'storybook'
  const managementEvents: Array<{ id: number; cursor: string; data: Record<string, unknown> }> = []
  const liveTerminalCommandSeqRef = { value: 0 }, liveTerminalStateRef = { commandSeq: 0, frame: 0, polls: 0, completed: false }
  const terminalLines = (message: string, frame: number) => [{ segments: [{ text: '253f286a856e Pulling fs layer 0B', fg: 'rgb(92, 92, 255)', bold: true }] }, { segments: [{ text: `${message} · frame ${frame}`, dim: true }] }]
  const queueProgressDemoSteps = [40, 44, 48, 52, 56, 60, 65, 70, 75, 80, 85, 90, 94, 97]
  let queueProgressDemoStep = 0
  let queueProgressDemoDirection = 1
  const cleanupRuntime: CleanupMockRuntimeState = {
    nextJobSeq: 0,
    staleApplyConsumed: false,
    confirmPendingConsumed: false, confirmFailureConsumed: false,
    nextScanRunSeq: 0,
    scanRuns: new Map(),
  }
  const rollbackTargetRaceByServiceId = new Map<string, RollbackTargetRaceState>(); const publishMockManagementEvent = (entities: Array<{ entityType: string; id: string }>, summary: Record<string, unknown>) => {
    const id = ++managementEventsSeqRef.value
    managementEvents.push({ id, cursor: formatMockManagementCursor(managementEventsGeneration, id), data: { type: 'entities_changed', domain: 'jobs', entities, version: id, summary } })
    if (managementEvents.length > 1_024) managementEvents.shift()
  }
  const publishMockCleanupManagementEvent = (summary: Record<string, unknown>) => {
    const id = ++managementEventsSeqRef.value
    managementEvents.push({ id, cursor: formatMockManagementCursor(managementEventsGeneration, id), data: { type: 'entities_changed', domain: 'cleanup', entities: [{ entityType: 'scan', id: 'active' }], version: id, summary } })
    if (managementEvents.length > 1_024) managementEvents.shift()
  }
  let deployCheckReportSequenceIndex = 0
  const advanceQueueProgressDemo = (): number | null => {
    if (!state || scenario !== 'queue-progress-smoothing') return null
    if (queueProgressDemoStep >= queueProgressDemoSteps.length - 1) queueProgressDemoDirection = -1
    if (queueProgressDemoStep <= 0) queueProgressDemoDirection = 1
    queueProgressDemoStep += queueProgressDemoDirection
    const completedPercent = queueProgressDemoSteps[queueProgressDemoStep]
    const plannedPercent = Math.min(100, completedPercent + 16)
    const updatedAt = nowIso()
    const patchProgress = (job: JobListItem | JobDetail | undefined) => {
      if (!job || job.id !== RUNNING_JOB_ID || !job.progress) return
      job.progress = {
        ...job.progress,
        phase: 'pulling',
        message: 'updating images',
        total: 100,
        plannedTotal: 100,
        current: completedPercent,
        percent: completedPercent,
        plannedCurrent: plannedPercent,
        plannedPercent,
        updatedAt,
      }
    }
    for (const job of state.jobs) patchProgress(job)
    patchProgress(state.jobById[RUNNING_JOB_ID])
    return completedPercent
  }
  globalThis.__DOCKREV_MOCK_DEBUG__ = makeMockDebug()
  globalThis.__DOCKREV_MOCK_EVENT_GATES__?.abortController?.abort()
  const serviceLogEventGates: MockServiceLogEventGateState = {
    released: new Set<string>(),
    waiting: new Set<string>(),
    abortController: new AbortController(),
  }
  globalThis.__DOCKREV_MOCK_EVENT_GATES__ = serviceLogEventGates
  if (typeof window !== 'undefined') {
    globalThis.EventSource = MockEventSource as unknown as typeof EventSource
  }
  MockEventSource.pollIntervalMs = resolveMockEventSourcePollInterval(scenario)
  function findService(serviceId: string) {
    if (!state) return null
    for (const st of Object.values(state.stackById)) {
      const svc = st.services.find((s) => s.id === serviceId)
      if (svc) return { stack: st, svc }
    }
    return null
  }
  function parseMockGitHubRepoRef(input: string | null | undefined): ServiceGitHubRepoRef | null {
    const trimmed = (input ?? '').trim()
    if (!trimmed) return null
    const match = trimmed.match(/^https?:\/\/(?:www\.)?github\.com\/([^/]+)\/([^/?#]+?)(?:\.git)?(?:[/?#].*)?$/i)
    if (!match) return null
    const owner = match[1]?.trim()
    const repo = match[2]?.trim()
    if (!owner || !repo) return null
    return {
      fullName: `${owner}/${repo}`,
      htmlUrl: `https://github.com/${owner}/${repo}`,
    }
  }
  function canApplyMockUpdate(service: StackDetail['services'][number]) {
    if (service.archived || isDockrevImageRef(service.image.ref)) return false
    const status = serviceRowStatus(service)
    return status === 'updatable' || status === 'hint'
  }
  function countMockUpdates(stack: StackDetail) {
    return stack.services.filter((service) => canApplyMockUpdate(service)).length
  }
  function syncStackListItem(stackId: string) {
    if (!state) return
    const detail = state.stackById[stackId]
    if (!detail) return
    const item = state.stacks.find((stack) => stack.id === stackId)
    if (!item) return
    item.updates = countMockUpdates(detail)
  }
  function selectUpdateServiceIds(scope: string, stackId: string | null, serviceId: string | null) {
    if (!state) return []
    if (scope === 'service') return serviceId ? [serviceId] : []
    if (scope === 'stack') {
      const stack = stackId ? state.stackById[stackId] : null
      return stack ? stack.services.filter((service) => canApplyMockUpdate(service)).map((service) => service.id) : []
    }
    return Object.values(state.stackById).flatMap((stack) =>
      stack.services.filter((service) => canApplyMockUpdate(service)).map((service) => service.id),
    )
  }
  function applyMockUpdateSettlement(
    serviceId: string,
    targetTag: string,
    targetDigest: string,
    pullTags: string[],
  ) {
    const found = findService(serviceId)
    if (!found || !found.svc.candidate) return
    const candidate = found.svc.candidate
    const previousDigest = found.svc.image.digest ?? ''
    const previousDisplayTag = found.svc.image.resolvedTag?.trim() || found.svc.image.tag?.trim() || null
    const nextTag = targetTag.trim()
    const nextDigest = targetDigest.trim()
    const nextResolvedTag = candidate.resolvedTag?.trim() || nextTag
    const normalizedPullTags = pullTags.map((tag) => tag.trim()).filter(Boolean)
    found.svc.image = {
      ...found.svc.image,
      tag: nextTag,
      digest: nextDigest,
      resolvedTag: nextResolvedTag,
      resolvedTags: Array.from(
        new Set([nextResolvedTag, ...normalizedPullTags, ...(found.svc.image.resolvedTags ?? [])].filter(Boolean)),
      ),
    }
    found.svc.candidate = null
    if (found.svc.versionInference) {
      found.svc.versionInference = {
        ...found.svc.versionInference,
        status: 'ready',
        checkedAt: nowIso(),
      }
    }
    syncStackListItem(found.stack.id)
    applyRollbackTargetRaceAfterUpdate({ rollbackTargets: state!.rollbackTargetByServiceId, raceByServiceId: rollbackTargetRaceByServiceId, scenario, serviceId, nextTag, nextDigest, nextResolvedTag, previousDigest, previousDisplayTag })
  }
  function buildHomepageNavResponse(f: Fixture): HomepageNavResponse {
    const generatedAt = new Date().toISOString()
    const staleAfterSeconds = Math.max(60, f.settings.resourceMonitor.sampleIntervalSeconds * 2)
    const resourceSummary = {
      enabled: f.settings.resourceMonitor.enabled,
      window: '1h',
      generatedAt,
      staleAfterSeconds,
      services: Object.values(f.stackById)
        .filter((stack) => !stack.archived)
        .flatMap((stack) => stack.services.filter((service) => !service.archived))
        .map((service) => {
          const samples = buildResourceHistorySamples(service.id, 60 * 60)
          const latest = samples[samples.length - 1] ?? null
          const previous = samples[samples.length - 2] ?? null
          const prevTs = previous ? Date.parse(previous.sampledAt) : Number.NaN
          const nextTs = latest ? Date.parse(latest.sampledAt) : Number.NaN
          const seconds = Number.isFinite(prevTs) && Number.isFinite(nextTs) ? (nextTs - prevTs) / 1000 : 0
          const rate = (prev: number | null | undefined, next: number | null | undefined) =>
            seconds > 0 && prev != null && next != null && next >= prev ? (next - prev) / seconds : null
          const sampledAtMs = latest ? Date.parse(latest.sampledAt) : Number.NaN
          return {
            serviceId: service.id,
            sampledAt: latest?.sampledAt ?? null,
            cpuPercent: latest?.cpuPercent ?? null,
            memUsedBytes: latest?.memUsedBytes ?? null,
            memLimitBytes: latest?.memLimitBytes ?? null,
            netRxRateBps: rate(previous?.netRxBytes, latest?.netRxBytes),
            netTxRateBps: rate(previous?.netTxBytes, latest?.netTxBytes),
            stale: !Number.isFinite(sampledAtMs) || Date.now() - sampledAtMs > staleAfterSeconds * 1000,
            sampleCount: samples.length,
          }
        }),
    }
    return {
      generatedAt,
      lastCheckAt: f.stacks.map((stack) => stack.lastCheckAt).sort().at(-1) ?? null,
      resourceSummary,
      items: Object.values(f.stackById)
        .filter((stack) => !stack.archived)
        .flatMap((stack) =>
          stack.services
            .filter((service) => !service.archived && service.homepage?.href)
            .map((service) => ({
              stackId: stack.id,
              stackName: stack.name,
              serviceId: service.id,
              serviceName: service.name,
              imageRef: service.image.ref,
              imageTag: service.image.tag,
              imageDigest: service.image.digest ?? null,
              imageResolvedTag: service.image.resolvedTag ?? null,
              imageResolvedTags: service.image.resolvedTags ?? null,
              isDockrev: isDockrevImageRef(service.image.ref),
              homepage: service.homepage!,
              candidate: service.candidate ?? null,
              ignore: service.ignore ?? null,
              versionInference: service.versionInference ?? null,
              newVersionDiscoveryCount: service.newVersionDiscoveryCount ?? null,
              settings: service.settings,
              archived: service.archived,
              resource:
                resourceSummary.services.find((item) => item.serviceId === service.id) ?? {
                  serviceId: service.id,
                  sampledAt: null,
                  cpuPercent: null,
                  memUsedBytes: null,
                  memLimitBytes: null,
                  netRxRateBps: null,
                  netTxRateBps: null,
                  stale: true,
                  sampleCount: 0,
                },
            })),
        ),
    }
  }

  function buildPublicNavigationResponse(f: Fixture): PublicNavigationResponse {
    const auth = f.settings.auth
    const authz = options.authz
    let viewer: PublicNavigationViewer
    if (auth.scheme === 'public') {
      viewer = { conclusion: 'public_mode' }
    } else if (authz?.state === 'blocked') {
      viewer =
        authz.reason === 'authz_not_administrator'
          ? {
              conclusion: 'forbidden',
              displayName: auth.currentUser?.trim() || '已认证用户',
              avatarUrl: auth.avatarUrl ?? null,
              loginUrl: auth.loginUrl ?? null,
              logoutUrl: auth.logoutUrl ?? null,
            }
          : { conclusion: 'unauthorized', loginUrl: auth.loginUrl ?? null }
    } else {
      viewer = {
        conclusion: 'administrator',
        displayName: auth.currentUser?.trim() || 'demo-admin',
        avatarUrl: auth.avatarUrl ?? null,
        logoutUrl: auth.logoutUrl ?? null,
      }
    }

    const grouped = new Map<string, PublicNavigationEntry[]>()
    for (const stack of Object.values(f.stackById)) {
      if (stack.archived || stack.missing) continue
      for (const service of stack.services) {
        if (service.archived) continue
        const homepage = service.homepage
        if (!homepage?.public) continue
        const href = (homepage.href ?? '').trim()
        const validHref =
          (href.startsWith('/') && !href.startsWith('//')) || /^https?:\/\//i.test(href)
        if (!href || !validHref) continue
        const category = homepage.group?.trim() || '未分类'
        const entries = grouped.get(category) ?? []
        entries.push({
          name: homepage.name?.trim() || service.name,
          description: homepage.description?.trim() || '',
          icon: homepage.icon?.trim() || null,
          href,
          status: service.lifecycleState ?? 'unknown',
        })
        grouped.set(category, entries)
      }
    }
    if (Object.keys(f.stackById).length > 0) {
      for (const [category, entry] of DEMO_PUBLIC_NAVIGATION) {
        const entries = grouped.get(category) ?? []
        entries.push(entry)
        grouped.set(category, entries)
      }
    }
    const categories = [...grouped.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([name, entries]) => ({
        name,
        entries: entries.sort(
          (left, right) => left.name.localeCompare(right.name) || left.href.localeCompare(right.href),
        ),
      }))
    return { generatedAt: new Date().toISOString(), viewer, categories }
  }
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
    const urlString = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const url = (() => {
      try {
        const baseHref = typeof window !== 'undefined' ? window.location.href : 'http://localhost'
        return new URL(urlString, baseHref)
      } catch {
        return null
      }
    })()
    const urlPath = url ? url.pathname : urlString
    const urlPathWithQuery = url ? `${url.pathname}${url.search}` : urlString
    const routeKey = `${method} ${urlPath}`
    const routeBehavior = options.dockrevApiBehaviorByRoute?.[routeKey]
    if (routeBehavior?.delayMs && routeBehavior.delayMs > 0) {
      await new Promise<void>((resolve) => globalThis.setTimeout(resolve, routeBehavior.delayMs))
    }
    if (routeBehavior && (routeBehavior.failTimes ?? 0) > 0) {
      const attempt = (apiRouteAttempts.get(routeKey) ?? 0) + 1
      apiRouteAttempts.set(routeKey, attempt)
      if (attempt <= (routeBehavior.failTimes ?? 0)) {
        return json(routeBehavior.failureBody ?? { error: 'mock route failure' }, {
          status: routeBehavior.failureStatus ?? 503,
        })
      }
    }
    if (
      scenario === 'settings-configured-load-slow' &&
      method === 'GET' &&
      (urlPath === '/api/settings' ||
        urlPath === '/api/notifications' ||
        urlPath === '/api/github-packages/settings')
    ) {
      await new Promise<void>((resolve) => {
        globalThis.setTimeout(() => resolve(), 550)
      })
    }
    if (urlPath === '/supervisor/health' && method === 'GET') {
      return json({ ok: true })
    }
    if (urlPath === '/supervisor/version' && method === 'GET') {
      return json(mockVersionResponse())
    }
    if (urlPath === '/supervisor/self-upgrade' && method === 'GET') {
      if (options.supervisorSelfUpgradeResponse) return json(options.supervisorSelfUpgradeResponse.body, { status: options.supervisorSelfUpgradeResponse.status })
      const buildVersion = mockVersionResponse().version
      return json({
        state: 'idle',
        opId: 'sup_mock',
        target: { image: 'ghcr.io/ivanli-cn/dockrev', tag: buildVersion, digest: null },
        previous: { tag: '0.0.0', digest: null },
        startedAt: nowIso(-60_000),
        updatedAt: nowIso(-30_000),
        progress: { step: 'done', message: 'idle' },
        logs: [],
      })
    }
    if (!urlPath.startsWith('/api/')) return realFetch(input, init)
    // Authorization is evaluated before any route handling, exactly like the
    // backend: an unauthorized visitor cannot read or write anything but the
    // public endpoints.
    const rejection = mockAuthzRejection(options.authz, urlPath, method, state?.settings.auth)
    if (rejection) return json(rejection.body, { status: rejection.status })
    // The public read the demo itself needs, mirroring the backend's exemption.
    if (method === 'GET' && urlPath === '/api/health') {
      return json({ ok: true })
    }
    if (method === 'GET' && urlPath.startsWith('/api/homepage-icons/')) {
      const [provider, ...path] = urlPath
        .slice('/api/homepage-icons/'.length)
        .split('/')
        .filter(Boolean)
      if (!provider || path.length === 0 || !['iconify', 'selfhst', 'dashboard'].includes(provider)) {
        return new Response(null, { status: 404 })
      }
      return new Response(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="4" fill="#64748b"/></svg>',
        { headers: { 'Content-Type': 'image/svg+xml' } },
      )
    }
    if (scenario === 'error') {
      return json({ error: 'mock error' }, { status: 500 })
    }
    if (!state) return json({ error: 'mock not initialized' }, { status: 500 })
    const f = state
    try {
      if (
        scenario === 'overview-homepage-slow-refresh' &&
        method === 'GET' &&
        urlPath === '/api/homepage/nav'
      ) {
        await new Promise<void>((resolve) => {
          globalThis.setTimeout(() => resolve(), 900)
        })
      }
      if (method === 'GET' && urlPath === '/api/homepage/nav') {
        if (scenario === 'overview-resource-monitor-error') {
          return json(
            { error: { code: 'upstream_error', message: 'homepage nav unavailable' } },
            { status: 503 },
          )
        }
        return json(buildHomepageNavResponse(f))
      }
      if (method === 'GET' && urlPath === '/api/public/navigation') {
        return json(buildPublicNavigationResponse(f))
      }
      const routeCtx: MockRouteContext = {
        scenario,
        state: f,
        method,
        init,
        url,
        urlPath,
        urlPathWithQuery,
        urlString,
        json,
        parseJsonBody,
        getString,
        getBoolean,
        isRecord,
        nowIso,
        makeMockDebug,
        findService,
        normalizeDigestValue,
        buildMockDigestTagData: (serviceId, imageTag, digestNorm, refreshed) => buildMockDigestTagData(scenario, serviceId, imageTag, digestNorm, refreshed),
        buildMockDiscoveryTimeline: (serviceId) =>
          buildMockDiscoveryTimelineResponse(serviceId, options, findService),
        buildMockGitHubReleasesResponse: (serviceId, page, perPage) =>
          buildMockGitHubReleasesResponse(
            serviceId,
            page,
            perPage,
            options,
            findService,
            parseMockGitHubRepoRef,
          ),
        buildMockGitHubReleasesDataset: (serviceId) =>
          buildMockGitHubReleasesDataset(
            serviceId,
            options,
            findService,
            parseMockGitHubRepoRef,
          ),
        applyMockUpdateSettlement,
        selectUpdateServiceIds,
        syncStackListItem,
        advanceQueueProgressDemo,
        ignoreSeqRef,
        jobSeqRef,
        jobsEventsSeqRef,
        digestSnapshotPendingAttempts,
        forcedDigestSnapshotPendingAttempts,
        cleanupRuntime,
        serviceLogEventGates,
      }
      if (method === 'GET' && urlPath === '/api/deploy-check/report' && options.deployCheckReportSequence?.length) { const sequence = options.deployCheckReportSequence; return json(sequence[Math.min(deployCheckReportSequenceIndex++, sequence.length - 1)]) }
      const ghcrResponse = await handleGhcrRoutes(routeCtx)
      if (ghcrResponse) return ghcrResponse
      const jobStateResponse = await handleJobStateRoutes(routeCtx)
      if (jobStateResponse) return jobStateResponse
      if (urlPath === '/api/version' && method === 'GET') {
        return json(mockVersionResponse())
      }
    if (urlPath === '/api/version-inference/overview' && method === 'GET') {
      const params = url?.searchParams ?? new URLSearchParams()
      const page = Math.max(1, Number(params.get('page') ?? '1') || 1)
      const perPage = Math.min(200, Math.max(1, Number(params.get('perPage') ?? '50') || 50))
      const q = (params.get('q') ?? '').trim().toLowerCase()
      const status = (params.get('status') ?? '').trim().toLowerCase()
      const validStatus = new Set(['', 'all', 'queued', 'running', 'ready', 'stale', 'all_failed'])
      if (!validStatus.has(status)) return json({ error: 'invalid status filter' }, { status: 400 })
      const summary = summarizeVersionInferenceRows(f.versionInferenceOverview.rows)
      const rows = f.versionInferenceOverview.rows.filter((row) => {
        if (status && status !== 'all' && row.status.toLowerCase() !== status) return false
        if (!q) return true
        const haystack = `${row.imageRepo} ${row.hostPlatform} ${row.key}`.toLowerCase()
        return haystack.includes(q)
      })
      const offset = (page - 1) * perPage
      const pagedRows = rows.slice(offset, offset + perPage)
      return json({
        worker: f.versionInferenceOverview.worker,
        gc: f.versionInferenceOverview.gc,
        summary,
        tasks: f.versionInferenceOverview.tasks,
        rows: pagedRows,
        page,
        perPage,
        total: rows.length,
      } satisfies VersionInferenceOverviewMock)
    }
    if (urlPath === '/api/version-inference/events' && method === 'GET') {
      const params = url?.searchParams ?? new URLSearchParams()
      const afterId = Number(params.get('afterId') ?? '0') || 0
      const events = f.versionInferenceEvents.filter((evt) => evt.id > afterId).slice(0, 200)
      const body = events
        .map((evt) => `id: ${evt.id}\nevent: version_inference_event\ndata: ${JSON.stringify(evt.data)}\n\n`)
        .join('')
      return new Response(body || ': keep-alive\n\n', {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'x-accel-buffering': 'no',
        },
      })
    }
    if (urlPath === '/api/events' && method === 'GET') {
      if (options.managementEventsPayload != null) return new Response(options.managementEventsPayload, { status: 200, headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'x-accel-buffering': 'no' } })
      const headers = init?.headers
      const headerCursor = headers instanceof Headers
        ? headers.get('Last-Event-ID')
        : Array.isArray(headers)
          ? headers.find(([key]) => key.toLowerCase() === 'last-event-id')?.[1] ?? null
          : headers && typeof headers === 'object'
            ? Object.entries(headers).find(([key]) => key.toLowerCase() === 'last-event-id')?.[1] ?? null
            : null
      const afterCursor = headerCursor || url?.searchParams.get('afterId') || ''
      const cursor = parseMockManagementCursor(afterCursor, managementEventsGeneration)
      const latestId = managementEventsSeqRef.value
      if (cursor.kind === 'resync') {
        const resyncCursor = formatMockManagementCursor(managementEventsGeneration, latestId)
        const data = { type: 'resync_required', domain: 'management', reason: cursor.reason, generation: managementEventsGeneration }
        return new Response(`id: ${resyncCursor}\nevent: resync_required\ndata: ${JSON.stringify(data)}\n\n`, { status: 200, headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'x-accel-buffering': 'no-cache' } })
      }
      const afterId = cursor.kind === 'valid' ? cursor.id : latestId
      const oldestId = managementEvents[0]?.id ?? latestId
      const cursorId = cursor.kind === 'valid' ? cursor.id : latestId
      const replayGap = managementEvents.length > 0 ? cursorId < oldestId - 1 : cursorId < latestId
      if (cursor.kind === 'valid' && (replayGap || cursor.id > latestId)) {
        const resyncCursor = formatMockManagementCursor(managementEventsGeneration, latestId)
        const data = { type: 'resync_required', domain: 'management', reason: 'cursor_expired', generation: managementEventsGeneration }
        return new Response(`id: ${resyncCursor}\nevent: resync_required\ndata: ${JSON.stringify(data)}\n\n`, { status: 200, headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'x-accel-buffering': 'no-cache' } })
      }
      const events = managementEvents.filter((event) => event.id > afterId).slice(0, 200)
      const body = events.map((event) => `id: ${event.cursor}\nevent: management\ndata: ${JSON.stringify(event.data)}\n\n`).join('')
      return new Response(`${body || ': keep-alive\n\n'}event: management_heartbeat\ndata: ${JSON.stringify({ type: 'management_heartbeat', generation: managementEventsGeneration })}\n\n`, { status: 200, headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'x-accel-buffering': 'no', 'x-dockrev-management-cursor': formatMockManagementCursor(managementEventsGeneration, latestId) } })
    }
    if (urlPath === '/api/jobs/events' && method === 'GET' && options.jobsEventsPayload != null) {
      const debug = globalThis.__DOCKREV_MOCK_DEBUG__ ?? (globalThis.__DOCKREV_MOCK_DEBUG__ = makeMockDebug())
      debug.jobsEventsCalls += 1
      return new Response(options.jobsEventsPayload ?? ': keep-alive\n\n', {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'x-accel-buffering': 'no',
        },
      })
    }
    if (urlPath === '/api/jobs/events' && method === 'GET' && scenario === 'queue-progress-smoothing') {
      const params = url?.searchParams ?? new URLSearchParams()
      const afterId = Number(params.get('afterId') ?? '0') || 0
      const events: Array<{ id: number; data: Record<string, unknown> }> = []
      const nextCompletedPercent = advanceQueueProgressDemo()
      if (nextCompletedPercent !== null) {
        jobsEventsSeqRef.value += 1
        events.push({
          id: jobsEventsSeqRef.value,
          data: {
            type: 'job_progress',
            jobId: RUNNING_JOB_ID,
            percent: nextCompletedPercent,
            ts: nowIso(),
          },
        })
      }
      const newEvents = events.filter((evt) => evt.id > afterId).slice(0, 200)
      const body = newEvents
        .map((evt) => `id: ${evt.id}\nevent: job_event\ndata: ${JSON.stringify(evt.data)}\n\n`)
        .join('')
      return new Response(body || ': keep-alive\n\n', {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'x-accel-buffering': 'no',
        },
      })
    }
    if (method === 'GET' && /^\/api\/jobs\/[^/]+\/events$/.test(urlPath)) {
      const params = url?.searchParams ?? new URLSearchParams()
      const afterId = Number(params.get('afterId') ?? '0') || 0
      const jobId = decodeURIComponent(urlPath.split('/')[3] ?? '')
      const live = f.jobById[jobId]
      if (!live) {
        return json({ error: 'not found' }, { status: 404 })
      }
      let transientBody = ''
      if ((scenario === 'queue-long-logs' || scenario === 'queue-backup-progress') && jobId === 'job-live-long' && live.status === 'running' && afterId >= live.logsLastId) {
        const nextId = live.logsLastId + 1
        const terminalActive = !liveTerminalStateRef.completed
        if (terminalActive && liveTerminalStateRef.commandSeq === 0) {
          liveTerminalStateRef.commandSeq = ++liveTerminalCommandSeqRef.value
          liveTerminalStateRef.frame = liveTerminalStateRef.polls = 0
        }
        liveTerminalStateRef.frame += 1; liveTerminalStateRef.polls += 1
        const commandSeq = liveTerminalStateRef.commandSeq, commandComplete = terminalActive && liveTerminalStateRef.polls >= 4
        const liveLine = scenario === 'queue-backup-progress'
          ? { ts: nowIso(), msg: `backup progress checkpoint ${nextId}` }
          : { ts: nowIso(), msg: nextId % 4 === 0 ? `stream tick ${nextId}: retry window still open; keeping the latest registry response in view` : `stream tick ${nextId}: live registry polling continues for the newest digest candidate` }
        const nextLine = commandComplete
          ? { ts: liveLine.ts, level: 'info', msg: `status=0 stdout=${liveLine.msg} stderr=` }
          : { ts: liveLine.ts, level: 'info', msg: terminalActive ? `terminal heartbeat ${liveTerminalStateRef.frame}: ${liveLine.msg}` : liveLine.msg }
        if (scenario !== 'queue-backup-progress' || commandComplete) {
          const nextLogs = [...live.logs, nextLine]
          live.logs = nextLogs.length > 500 ? nextLogs.slice(-500) : nextLogs
          live.logsLastId = nextId
        }
        transientBody = terminalActive
          ? [
              scenario === 'queue-backup-progress'
                ? `event: job_progress\ndata: ${JSON.stringify({ type: 'job_progress', progress: { phase: 'backup', message: 'backing up production', current: 0, total: 1, percent: 31 + Math.min(liveTerminalStateRef.frame, 3), plannedCurrent: 0, plannedTotal: 1, plannedPercent: 31 + Math.min(liveTerminalStateRef.frame, 3), currentTarget: 'production', backup: { phase: 'compressing', estimatedTotalBytes: 134_217_728, processedBytes: 67_108_864 + liveTerminalStateRef.frame * 1_048_576, compressedBytes: 20_028_211 + liveTerminalStateRef.frame * 262_144, throughputBps: 96_887_194, etaSeconds: Math.max(0, 4 - liveTerminalStateRef.frame) }, updatedAt: liveLine.ts } })}\n\n`
                : '',
              `event: job_live_terminal\ndata: ${JSON.stringify({ type: 'job_live_terminal', ts: liveLine.ts, commandSeq, lines: scenario === 'queue-backup-progress' ? [{ segments: [{ text: `[####------] 40% 63.3MB 91.2MB/s ETA 4s zstd-size 18.7MB · frame ${liveTerminalStateRef.frame}`, dim: true }] }] : terminalLines('[####------] 40% 63.3MB 91.2MB/s ETA 4s zstd-size 18.7MB', liveTerminalStateRef.frame) })}\n\n`,
              `event: job_live_terminal\ndata: ${JSON.stringify({ type: 'job_live_terminal', ts: liveLine.ts, commandSeq, lines: scenario === 'queue-backup-progress' ? [{ segments: [{ text: `[#####-----] 51% 64.1MB 92.4MB/s ETA 3s zstd-size 19.1MB · frame ${liveTerminalStateRef.frame}`, dim: true }] }] : terminalLines('[#####-----] 51% 64.1MB 92.4MB/s ETA 3s zstd-size 19.1MB', liveTerminalStateRef.frame) })}\n\n`,
              commandComplete
                ? `event: job_live_command_complete\ndata: ${JSON.stringify({ type: 'job_live_command_complete', commandSeq, hadOutput: true })}\n\n`
                : '',
            ].join('')
          : ''
        if (commandComplete) {
          liveTerminalStateRef.commandSeq = liveTerminalStateRef.frame = liveTerminalStateRef.polls = 0; liveTerminalStateRef.completed = true
        }
      }
      const startIndex = Math.max(0, afterId)
      const nextLines = live.logs.slice(startIndex).slice(0, 200)
      const body = transientBody + nextLines
        .map((line, index) => {
          const eventId = afterId + index + 1
          return `id: ${eventId}\nevent: job_log\ndata: ${JSON.stringify({ type: 'job_log', ...line })}\n\n`
        })
        .join('')
      return new Response(body || ': keep-alive\n\n', {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'x-accel-buffering': 'no',
        },
      })
    }
    const cleanupResponse = await handleCleanupRoutes({
      cleanupScenario,
      cleanupRuntime,
      fixture: f,
      method,
      urlPath,
      init,
      publishCleanupEvent: publishMockCleanupManagementEvent,
    })
    if (cleanupResponse) return cleanupResponse
    // stacks
    const lifecycleResponse = handleServiceLifecycleRoute({ scenario, method, urlPath, init, fixture: f, findService, jobSeqRef, json })
    if (lifecycleResponse) return lifecycleResponse
    const stackRecordResponse = handleStackRecordRoutes({ method, urlPath, urlPathWithQuery, fixture: f, scenario })
    if (stackRecordResponse) return stackRecordResponse
    const stackResourceResponse = handleStackResourceRoutes({ method, urlPath, url: url ?? null, fixture: f, scenario, json })
    if (stackResourceResponse) return stackResourceResponse
    if (method === 'GET' && urlPath.startsWith('/api/stacks/') && urlPath.endsWith('/settings')) {
      const id = decodeURIComponent(urlPath.split('/').slice(3, -1).join('/'))
      const settings = f.stackSettingsById[id] ?? { autoUpdatePolicy: { mode: 'override', enabled: false, rules: [] } }
      return json(settings)
    }
    if (method === 'PUT' && urlPath.startsWith('/api/stacks/') && urlPath.endsWith('/settings')) {
      const id = decodeURIComponent(urlPath.split('/').slice(3, -1).join('/'))
      const body = typeof init?.body === 'string' ? init.body : ''
      const parsed = body ? (JSON.parse(body) as StackSettings) : null
      if (parsed) f.stackSettingsById[id] = parsed
      const dbg = globalThis.__DOCKREV_MOCK_DEBUG__ ?? (globalThis.__DOCKREV_MOCK_DEBUG__ = makeMockDebug())
      dbg.stackSettingsPutCalls += 1
      dbg.lastStackSettingsPut = { stackId: id, settings: parsed }
      return json({ ok: true })
    }
    if (method === 'GET' && urlPath.startsWith('/api/stacks/')) {
      const id = decodeURIComponent(urlPath.split('/').slice(3).join('/'))
      const dbg = globalThis.__DOCKREV_MOCK_DEBUG__ ?? (globalThis.__DOCKREV_MOCK_DEBUG__ = makeMockDebug())
      dbg.stackDetailCalls += 1
      dbg.stackDetailCallsById[id] = (dbg.stackDetailCallsById[id] ?? 0) + 1
      const st = f.stackById[id]
      if (!st) return json({ error: 'not found' }, { status: 404 })
      return json({ stack: st })
    }
    if (method === 'POST' && urlPath.startsWith('/api/stacks/') && urlPath.endsWith('/archive')) {
      const id = decodeURIComponent(urlPath.split('/').slice(3, -1).join('/'))
      const item = f.stacks.find((s) => s.id === id)
      if (item) item.archived = true
      if (item) item.archivedServices = f.stackById[id]?.services.filter((s) => Boolean(s.archived)).length ?? 0
      if (f.stackById[id]) f.stackById[id].archived = true
      return new Response(null, { status: 204 })
    }
    if (method === 'POST' && urlPath.startsWith('/api/stacks/') && urlPath.endsWith('/restore')) {
      const id = decodeURIComponent(urlPath.split('/').slice(3, -1).join('/'))
      const item = f.stacks.find((s) => s.id === id)
      if (item) item.archived = false
      if (f.stackById[id]) f.stackById[id].archived = false
      return new Response(null, { status: 204 })
    }
    // checks / updates
    if (method === 'POST' && urlPath === '/api/checks') return json({ checkId: `check-${Math.random().toString(16).slice(2)}` })
    if (method === 'POST' && urlPath === '/api/updates') {
      const body = typeof init?.body === 'string' ? init.body : ''
      const parsed = body ? (JSON.parse(body) as Record<string, unknown>) : {}
      const dbg = globalThis.__DOCKREV_MOCK_DEBUG__ ?? (globalThis.__DOCKREV_MOCK_DEBUG__ = makeMockDebug())
      dbg.lastUpdateRequest = parsed
      dbg.lastUpdateUrl = urlPath
      dbg.lastUpdateMethod = method
      const stackId = typeof parsed.stackId === 'string' ? parsed.stackId : null
      const serviceId = typeof parsed.serviceId === 'string' ? parsed.serviceId : null
      const scope = typeof parsed.scope === 'string' ? parsed.scope : 'service'
      const mode = typeof parsed.mode === 'string' ? parsed.mode : 'dry-run'
      const targetTag = typeof parsed.targetTag === 'string' ? parsed.targetTag.trim() : ''
      const targetDigest = typeof parsed.targetDigest === 'string' ? parsed.targetDigest.trim() : ''
      const pullTags = Array.isArray(parsed.pullTags)
        ? parsed.pullTags.map((tag) => (typeof tag === 'string' ? tag.trim() : '')).filter(Boolean)
        : null
      const targets = Array.isArray(parsed.targets)
        ? parsed.targets.map((item) => (item && typeof item === 'object' ? (item as Record<string, unknown>) : null))
        : null
      if (scope === 'service' && !serviceId) {
        return json(
          { error: { code: 'invalid_argument', message: 'serviceId is required for scope=service' } },
          { status: 400 },
        )
      }
      if (scope === 'stack' && !stackId) {
        return json(
          { error: { code: 'invalid_argument', message: 'stackId is required for scope=stack' } },
          { status: 400 },
        )
      }
      const affectedServiceIds = selectUpdateServiceIds(scope, stackId, serviceId)
      const targetsByService = new Map<string, { targetTag: string; targetDigest: string; pullTags: string[] }>()
      if (scope === 'service') {
        if (!targetTag || !targetDigest || pullTags == null) {
          return json(
            { error: { code: 'invalid_argument', message: 'targetTag/targetDigest/pullTags is required for scope=service' } },
            { status: 400 },
          )
        }
        targetsByService.set(serviceId!, { targetTag, targetDigest, pullTags })
      } else {
        if ('targetTag' in parsed || 'targetDigest' in parsed || 'pullTags' in parsed) {
          return json(
            { error: { code: 'invalid_argument', message: 'targetTag/targetDigest/pullTags is only supported for scope=service' } },
            { status: 400 },
          )
        }
        if (targets == null) {
          return json(
            { error: { code: 'invalid_argument', message: 'targets is required for scope=stack/all' } },
            { status: 400 },
          )
        }
        for (const item of targets) {
          const nextServiceId = typeof item?.serviceId === 'string' ? item.serviceId.trim() : ''
          const nextTargetTag = typeof item?.targetTag === 'string' ? item.targetTag.trim() : ''
          const nextTargetDigest = typeof item?.targetDigest === 'string' ? item.targetDigest.trim() : ''
          const nextPullTags = Array.isArray(item?.pullTags)
            ? item.pullTags.map((tag) => (typeof tag === 'string' ? tag.trim() : '')).filter(Boolean)
            : null
          if (!nextServiceId || !nextTargetTag || !nextTargetDigest || nextPullTags == null) {
            return json(
              { error: { code: 'invalid_argument', message: 'targets[*] must include serviceId/targetTag/targetDigest/pullTags' } },
              { status: 400 },
            )
          }
          if (targetsByService.has(nextServiceId)) {
            return json(
              { error: { code: 'invalid_argument', message: 'targets contains duplicate serviceId' } },
              { status: 400 },
            )
          }
          targetsByService.set(nextServiceId, {
            targetTag: nextTargetTag,
            targetDigest: nextTargetDigest,
            pullTags: nextPullTags,
          })
        }
        const missingServiceIds = affectedServiceIds.filter((id) => !targetsByService.has(id))
        const extraServiceIds = [...targetsByService.keys()].filter((id) => !affectedServiceIds.includes(id))
        if (missingServiceIds.length > 0 || extraServiceIds.length > 0) {
          return json(
            {
              error: {
                code: 'invalid_argument',
                message: 'targets must exactly cover the selected services for this scope',
                details: { missingServiceIds, extraServiceIds },
              },
            },
            { status: 400 },
          )
        }
      }
      jobSeqRef.value += 1
      const jobId = `job-ui-${jobSeqRef.value}`
      const startsQueued = scenario === 'dashboard-demo-slow-update'
      const job: JobListItem = {
        id: jobId,
        type: 'update',
        scope,
        stackId: stackId ?? undefined,
        serviceId: serviceId ?? undefined,
        status: startsQueued ? 'queued' : 'running',
        createdBy: 'ivan',
        reason: 'ui',
        createdAt: nowIso(-2_000),
        startedAt: startsQueued ? null : nowIso(-1_000),
        finishedAt: null,
        allowArchMismatch: Boolean(parsed.allowArchMismatch),
        backupMode: typeof parsed.backupMode === 'string' ? parsed.backupMode : 'inherit',
        summary: {},
      }
      f.jobs = [job, ...f.jobs]
      f.jobById[jobId] = {
        ...job,
        logs: [
          { ts: nowIso(-900), level: 'info', msg: 'Queued by UI.' },
          { ts: nowIso(-300), level: 'info', msg: mode === 'apply' ? 'Apply started...' : 'Dry run started...' },
        ],
        logsLastId: 2,
      }
      if (startsQueued) {
        window.setTimeout(() => {
          const current = f.jobById[jobId]
          if (!current || current.status !== 'queued') return
          const startedAt = nowIso()
          f.jobById[jobId] = { ...current, status: 'running', startedAt }
          f.jobs = f.jobs.map((row) => (row.id === jobId ? { ...row, status: 'running', startedAt } : row))
          publishMockManagementEvent(
            [{ entityType: 'job', id: jobId }],
            { jobId, status: 'running', jobType: 'update', scope, stackId, serviceId },
          )
          persistState()
        }, 350)
      }
      const updateFinishDelayMs = scenario === 'dashboard-demo-slow-update' ? 4_500 : 1_400; const settleDelayMs = scenario === 'dashboard-demo-slow-update' ? 280 : 220
      const settleServices = () => {
        if (!state) return
        for (const affectedId of affectedServiceIds) {
          const target = targetsByService.get(affectedId)
          if (target) applyMockUpdateSettlement(affectedId, target.targetTag, target.targetDigest, target.pullTags)
        }
        persistState()
      }
      const finishUpdateJob = () => {
        const current = f.jobById[jobId]
        if (!current || (current.status !== 'queued' && current.status !== 'running')) return
        const finishedAt = nowIso(), nextLogs = [...current.logs, { ts: finishedAt, level: 'info', msg: 'Mock job finished.' }]
        f.jobById[jobId] = { ...current, status: 'success', finishedAt, logs: nextLogs, logsLastId: nextLogs.length }
        f.jobs = f.jobs.map((row) => (row.id === jobId ? { ...row, status: 'success', finishedAt } : row))
        const entities = affectedServiceIds.map((affectedId) => ({ entityType: 'service', id: affectedId })).concat(stackId ? [{ entityType: 'stack', id: stackId }] : [], [{ entityType: 'job', id: jobId }])
        publishMockManagementEvent(entities, { jobId, status: 'success', jobType: 'update', scope, stackId, serviceId, serviceIds: affectedServiceIds, terminal: true })
        persistState()
      }
      window.setTimeout(() => {
        window.setTimeout(() => { settleServices(); finishUpdateJob() }, settleDelayMs)
      }, updateFinishDelayMs)
      return json({ jobId })
    }
    if (method === 'GET' && urlPath.startsWith('/api/services/') && urlPath.endsWith('/rollback-target')) {
      const serviceId = decodeURIComponent(urlPath.split('/').slice(3, -1).join('/'))
      const found = findService(serviceId)
      if (!found) return json({ error: { code: 'not_found', message: 'service not found' } }, { status: 404 })
      const currentDigest = found.svc.image.digest ?? ''
      const currentDisplayTag = found.svc.image.resolvedTag ?? found.svc.image.tag ?? null
      const rollbackRaceResponse = await maybeServeRollbackTargetRaceResponse(scenario, serviceId, rollbackTargetRaceByServiceId)
      if (rollbackRaceResponse) return json(rollbackRaceResponse satisfies ServiceRollbackTargetResponse)
      const target = state.rollbackTargetByServiceId[serviceId]
      if (!target) {
        return json({
          available: false,
          currentDigest,
          currentDisplayTag,
          targetDigest: null,
          targetDisplayTag: null,
          sourceUpdateJobId: null,
          sourceFinishedAt: null,
          unavailableReason: 'no_matching_update_history',
          activeJobId: null,
          activeJobStatus: null,
        } satisfies ServiceRollbackTargetResponse)
      }
      return json({
        ...target,
        currentDigest: target.currentDigest || currentDigest,
        currentDisplayTag: target.currentDisplayTag ?? currentDisplayTag,
      } satisfies ServiceRollbackTargetResponse)
    }
    if (method === 'POST' && urlPath.startsWith('/api/services/') && urlPath.endsWith('/rollback')) {
      const serviceId = decodeURIComponent(urlPath.split('/').slice(3, -1).join('/'))
      const found = findService(serviceId)
      if (!found) return json({ error: { code: 'not_found', message: 'service not found' } }, { status: 404 })
      const target = f.rollbackTargetByServiceId[serviceId] ?? {
        available: false,
        currentDigest: found.svc.image.digest ?? '',
        currentDisplayTag: found.svc.image.resolvedTag ?? found.svc.image.tag ?? null,
        targetDigest: null,
        targetDisplayTag: null,
        sourceUpdateJobId: null,
        sourceFinishedAt: null,
        unavailableReason: 'no_matching_update_history',
        activeJobId: null,
        activeJobStatus: null,
      } satisfies ServiceRollbackTargetResponse
      if (!target.available || !target.targetDigest) {
        return json(
          {
            error: {
              code: 'conflict',
              message: 'service rollback is unavailable',
              details: {
                reason: target.unavailableReason ?? 'no_matching_update_history',
                existingJobId: target.activeJobId ?? null,
              },
            },
          },
          { status: 409 },
        )
      }
      jobSeqRef.value += 1
      const jobId = `job-rollback-ui-${jobSeqRef.value}`
      const createdAt = nowIso(-1_500)
      const startedAt = nowIso(-1_000)
      const job: JobListItem = {
        id: jobId,
        type: 'rollback',
        scope: 'service',
        stackId: found.stack.id,
        serviceId,
        status: 'running',
        createdBy: 'ivan',
        reason: 'ui',
        createdAt,
        startedAt,
        finishedAt: null,
        allowArchMismatch: false,
        backupMode: 'inherit',
        summary: {
          mode: 'rollback',
          currentDigest: target.currentDigest,
          currentDisplayTag: target.currentDisplayTag ?? null,
          targetDigest: target.targetDigest,
          targetDisplayTag: target.targetDisplayTag ?? null,
          sourceUpdateJobId: target.sourceUpdateJobId ?? null,
          sourceFinishedAt: target.sourceFinishedAt ?? null,
        },
      }
      f.jobs = [job, ...f.jobs]
      f.jobById[jobId] = {
        ...job,
        logs: [
          { ts: createdAt, level: 'info', msg: 'Rollback queued by UI.' },
          { ts: startedAt, level: 'info', msg: 'Rollback started...' },
        ],
        logsLastId: 2,
      }
      f.rollbackTargetByServiceId[serviceId] = {
        ...target,
        available: false,
        activeJobId: jobId,
        activeJobStatus: 'running',
        unavailableReason: 'rollback_in_progress',
      }
      window.setTimeout(() => {
        const live = f.jobById[jobId]
        if (!live || (live.status !== 'queued' && live.status !== 'running')) return
        const finishedAt = nowIso()
        found.svc.image = {
          ...found.svc.image,
          digest: target.targetDigest!,
          resolvedTag: target.targetDisplayTag ?? found.svc.image.resolvedTag ?? found.svc.image.tag,
          tag: target.targetDisplayTag ?? found.svc.image.tag,
          resolvedTags: target.targetDisplayTag
            ? Array.from(new Set([target.targetDisplayTag, ...(found.svc.image.resolvedTags ?? [])].filter(Boolean)))
            : found.svc.image.resolvedTags ?? null,
        }
        found.svc.candidate = null
        syncStackListItem(found.stack.id)
        const nextLogs = [...live.logs, { ts: finishedAt, level: 'info', msg: 'Rollback finished.' }]
        f.jobById[jobId] = {
          ...live,
          status: 'rolled_back',
          finishedAt,
          logs: nextLogs,
          logsLastId: nextLogs.length,
        }
        f.jobs = f.jobs.map((row) => (row.id === jobId ? { ...row, status: 'rolled_back', finishedAt } : row))
        f.rollbackTargetByServiceId[serviceId] = {
          available: false,
          currentDigest: target.targetDigest!,
          currentDisplayTag: target.targetDisplayTag ?? found.svc.image.resolvedTag ?? found.svc.image.tag ?? null,
          targetDigest: null,
          targetDisplayTag: null,
          sourceUpdateJobId: target.sourceUpdateJobId ?? null,
          sourceFinishedAt: target.sourceFinishedAt ?? finishedAt,
          unavailableReason: 'no_matching_update_history',
          activeJobId: null,
          activeJobStatus: null,
        }
        persistState()
      }, 1_200)
      return json({ jobId })
    }
    const serviceStateResponse = await handleServiceStateRoutes(routeCtx)
    if (serviceStateResponse) return serviceStateResponse
    return json({ error: `unhandled mock route: ${method} ${urlString}` }, { status: 501 })
    } finally {
      persistState()
    }
  }
}
