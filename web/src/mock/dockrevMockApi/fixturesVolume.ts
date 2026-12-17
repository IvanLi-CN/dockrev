import type { Service } from '../../api'
import { nowIso, type Fixture } from './shared'

/**
 * A demo preset with a realistic amount of data.
 *
 * The hand-written fixtures describe one or two stacks, which is right for a
 * component story and wrong for a demo: a reviewer cannot tell whether the
 * overview grid, the service list, the queue or the command palette hold up at
 * scale, because nothing is at scale. This module appends a coherent second
 * world -- more stacks, more services, more jobs -- without touching the ids the
 * deep-linked scenes point at (`stack-prod`, `svc-prod-api` and friends), so
 * every scene keeps working with the volume on.
 */

type ServiceSpec = {
  name: string
  image: string
  tag: string
  candidate: string | null
  lifecycle?: Service['lifecycleState']
  ignored?: string
  group: string
  icon: string
  href: string
  description: string
}

type StackSpec = {
  id: string
  name: string
  services: ServiceSpec[]
}

const STACKS: readonly StackSpec[] = [
  {
    id: 'stack-edge',
    name: 'edge',
    services: [
      { name: 'cdn', image: 'nginx', tag: '1.27.1', candidate: '1.27.3', group: 'Edge', icon: 'si-nginx', href: 'https://cdn.acme.example', description: 'Static asset edge' },
      { name: 'router', image: 'traefik', tag: '3.1.2', candidate: '3.2.0', group: 'Edge', icon: 'si-traefikproxy', href: 'https://router.acme.example', description: 'Ingress and TLS termination' },
      { name: 'tls', image: 'ghcr.io/acme/tls', tag: '2.4.0', candidate: null, group: 'Edge', icon: 'si-letsencrypt', href: 'https://tls.acme.example', description: 'Certificate issuance' },
      { name: 'geo', image: 'ghcr.io/acme/geo', tag: '1.8.2', candidate: null, group: 'Edge', icon: 'si-openstreetmap', href: 'https://geo.acme.example', description: 'Geo lookup cache' },
    ],
  },
  {
    id: 'stack-web',
    name: 'web',
    services: [
      { name: 'web', image: 'ghcr.io/acme/web', tag: '8.3.0', candidate: '8.4.1', group: 'Web', icon: 'si-nextdotjs', href: 'https://acme.example', description: 'Public site' },
      { name: 'docs', image: 'ghcr.io/acme/docs', tag: '3.1.0', candidate: '3.1.2', group: 'Web', icon: 'si-docusaurus', href: 'https://docs.acme.example', description: 'Product documentation' },
      { name: 'blog', image: 'ghcr.io/acme/blog', tag: '2.0.4', candidate: null, group: 'Web', icon: 'si-hugo', href: 'https://blog.acme.example', description: 'Engineering blog' },
      { name: 'assets', image: 'nginx', tag: '1.27.1', candidate: null, group: 'Web', icon: 'si-nginx', href: 'https://assets.acme.example', description: 'Origin for the CDN' },
      { name: 'search', image: 'getmeili/meilisearch', tag: '1.9.0', candidate: '1.10.0', group: 'Web', icon: 'si-meilisearch', href: 'https://search.acme.example', description: 'Site search index' },
    ],
  },
  {
    id: 'stack-data',
    name: 'data',
    services: [
      { name: 'clickhouse', image: 'clickhouse/clickhouse-server', tag: '24.3', candidate: '24.8', group: 'Data', icon: 'si-clickhouse', href: 'https://ch.acme.example', description: 'Event warehouse' },
      { name: 'minio', image: 'minio/minio', tag: 'RELEASE.2024-08-17', candidate: null, group: 'Data', icon: 'si-minio', href: 'https://s3.acme.example', description: 'Object storage' },
      { name: 'redis', image: 'redis', tag: '7.4.0', candidate: '7.4.1', group: 'Data', icon: 'si-redis', href: 'https://redis.acme.example', description: 'Session and queue cache' },
      { name: 'backup', image: 'ghcr.io/acme/backup', tag: '1.9.0', candidate: null, lifecycle: 'stopped', group: 'Data', icon: 'si-restic', href: 'https://backup.acme.example', description: 'Nightly snapshot runner' },
    ],
  },
  {
    id: 'stack-observe',
    name: 'observe',
    services: [
      { name: 'grafana', image: 'grafana/grafana', tag: '11.2.0', candidate: '11.3.0', group: 'Monitoring', icon: 'si-grafana', href: 'https://grafana.acme.example', description: 'Dashboards' },
      { name: 'alertmanager', image: 'quay.io/prometheus/alertmanager', tag: '0.27.0', candidate: '0.28.0', group: 'Monitoring', icon: 'si-prometheus', href: 'https://alerts.acme.example', description: 'Alert routing' },
      { name: 'node-exporter', image: 'quay.io/prometheus/node-exporter', tag: '1.8.1', candidate: null, lifecycle: 'stopped', group: 'Monitoring', icon: 'si-prometheus', href: 'https://nodes.acme.example', description: 'Host metrics' },
      { name: 'blackbox', image: 'quay.io/prometheus/blackbox-exporter', tag: '0.25.0', candidate: null, group: 'Monitoring', icon: 'si-prometheus', href: 'https://probes.acme.example', description: 'Synthetic probes' },
    ],
  },
  {
    id: 'stack-media',
    name: 'media',
    services: [
      { name: 'imgproxy', image: 'darthsim/imgproxy', tag: '3.26.0', candidate: '3.27.0', group: 'Media', icon: 'si-imagedotsc', href: 'https://img.acme.example', description: 'On-demand image resize' },
      { name: 'transcode', image: 'ghcr.io/acme/transcode', tag: '1.2.0', candidate: null, lifecycle: 'partial', group: 'Media', icon: 'si-ffmpeg', href: 'https://video.acme.example', description: 'Video renditions' },
      { name: 'camo', image: 'ghcr.io/acme/camo', tag: '2.1.0', candidate: null, group: 'Media', icon: 'si-safari', href: 'https://camo.acme.example', description: 'Image proxy' },
    ],
  },
  {
    id: 'stack-lab',
    name: 'lab',
    services: [
      { name: 'jupyter', image: 'quay.io/jupyter/base-notebook', tag: '2024-08-01', candidate: null, group: 'Lab', icon: 'si-jupyter', href: 'https://lab.acme.example', description: 'Analysis notebooks' },
      { name: 'mlflow', image: 'ghcr.io/mlflow/mlflow', tag: '2.16.0', candidate: '2.17.0', group: 'Lab', icon: 'si-mlflow', href: 'https://mlflow.acme.example', description: 'Experiment tracking' },
      { name: 'qdrant', image: 'qdrant/qdrant', tag: '1.11.0', candidate: '1.12.0', group: 'Lab', icon: 'si-qdrant', href: 'https://vectors.acme.example', description: 'Embedding store' },
      { name: 'ray', image: 'rayproject/ray', tag: '2.35.0', candidate: null, lifecycle: 'unknown', group: 'Lab', icon: 'si-ray', href: 'https://ray.acme.example', description: 'Batch inference' },
      { name: 'registry-mirror', image: 'registry', tag: '2', candidate: null, lifecycle: 'stopped', group: 'Lab', icon: 'si-docker', href: 'https://registry.acme.example', description: 'Pull-through mirror' },
    ],
  },
]

/** Stable 64-hex digest per seed, so screenshots never drift between runs. */
function digestFor(seed: string): string {
  let hash = 0x811c9dc5
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  let out = ''
  let state = hash
  while (out.length < 64) {
    state = (Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0
    out += state.toString(16).padStart(8, '0')
  }
  return `sha256:${out.slice(0, 64)}`
}

function volumeService(stackId: string, spec: ServiceSpec): Service {
  const id = `svc-${stackId.replace(/^stack-/, '')}-${spec.name}`
  return {
    id,
    name: spec.name,
    lifecycleState: spec.lifecycle ?? 'running',
    image: {
      ref: `${spec.image}:${spec.tag}`,
      tag: spec.tag,
      digest: digestFor(`${id}:current`),
    },
    candidate: spec.candidate
      ? {
          tag: spec.candidate,
          digest: digestFor(`${id}:candidate`),
          archMatch: 'match',
          arch: ['linux/amd64'],
        }
      : null,
    ignore: spec.ignored
      ? { matched: true, ruleId: `ignore-${id}`, reason: spec.ignored }
      : null,
    homepage: {
      group: spec.group,
      name: spec.name,
      icon: spec.icon,
      href: spec.href,
      description: spec.description,
    },
    settings: { autoRollback: true, backupTargets: { bindPaths: {}, volumeNames: {} }, repoUrl: spec.image },
  }
}

type JobSpec = {
  service: string
  status: 'running' | 'queued' | 'success' | 'failed' | 'canceled'
  createdBy: string
  reason: string
  from: string
  to: string
  ageMs: number
}

const HOUR = 3_600_000

const JOBS: readonly JobSpec[] = [
  { service: 'stack-media:transcode', status: 'running', createdBy: 'auto-policy', reason: 'auto_policy', from: '1.2.0', to: '1.3.0', ageMs: 4 * 60_000 },
  { service: 'stack-web:web', status: 'running', createdBy: 'ivan', reason: 'manual', from: '8.3.0', to: '8.4.1', ageMs: 9 * 60_000 },
  { service: 'stack-data:clickhouse', status: 'running', createdBy: 'ghcr-webhook', reason: 'webhook', from: '24.3', to: '24.8', ageMs: 14 * 60_000 },
  { service: 'stack-web:docs', status: 'queued', createdBy: 'auto-policy', reason: 'auto_policy', from: '3.1.0', to: '3.1.2', ageMs: 22 * 60_000 },
  { service: 'stack-observe:grafana', status: 'queued', createdBy: 'auto-policy', reason: 'auto_policy', from: '11.2.0', to: '11.3.0', ageMs: 26 * 60_000 },
  { service: 'stack-edge:cdn', status: 'queued', createdBy: 'ivan', reason: 'manual', from: '1.27.1', to: '1.27.3', ageMs: 31 * 60_000 },
  { service: 'stack-data:redis', status: 'success', createdBy: 'auto-policy', reason: 'auto_policy', from: '7.3.2', to: '7.4.0', ageMs: 2 * HOUR },
  { service: 'stack-observe:alertmanager', status: 'success', createdBy: 'ghcr-webhook', reason: 'webhook', from: '0.26.0', to: '0.27.0', ageMs: 3 * HOUR },
  { service: 'stack-web:search', status: 'success', createdBy: 'ivan', reason: 'manual', from: '1.8.0', to: '1.9.0', ageMs: 5 * HOUR },
  { service: 'stack-media:imgproxy', status: 'success', createdBy: 'auto-policy', reason: 'auto_policy', from: '3.25.0', to: '3.26.0', ageMs: 7 * HOUR },
  { service: 'stack-lab:mlflow', status: 'success', createdBy: 'auto-policy', reason: 'auto_policy', from: '2.15.0', to: '2.16.0', ageMs: 9 * HOUR },
  { service: 'stack-lab:qdrant', status: 'success', createdBy: 'ghcr-webhook', reason: 'webhook', from: '1.10.0', to: '1.11.0', ageMs: 12 * HOUR },
  { service: 'stack-edge:router', status: 'success', createdBy: 'ivan', reason: 'manual', from: '3.0.4', to: '3.1.2', ageMs: 15 * HOUR },
  { service: 'stack-data:minio', status: 'success', createdBy: 'auto-policy', reason: 'auto_policy', from: 'RELEASE.2024-07-31', to: 'RELEASE.2024-08-17', ageMs: 18 * HOUR },
  { service: 'stack-edge:tls', status: 'success', createdBy: 'auto-policy', reason: 'auto_policy', from: '2.3.1', to: '2.4.0', ageMs: 21 * HOUR },
  { service: 'stack-observe:blackbox', status: 'success', createdBy: 'ivan', reason: 'manual', from: '0.24.0', to: '0.25.0', ageMs: 26 * HOUR },
  { service: 'stack-web:blog', status: 'success', createdBy: 'ghcr-webhook', reason: 'webhook', from: '2.0.1', to: '2.0.4', ageMs: 30 * HOUR },
  { service: 'stack-media:camo', status: 'failed', createdBy: 'auto-policy', reason: 'auto_policy', from: '2.0.8', to: '2.1.0', ageMs: 4 * HOUR },
  { service: 'stack-data:backup', status: 'failed', createdBy: 'ivan', reason: 'manual', from: '1.8.2', to: '1.9.0', ageMs: 11 * HOUR },
  { service: 'stack-lab:ray', status: 'failed', createdBy: 'auto-policy', reason: 'auto_policy', from: '2.34.0', to: '2.35.0', ageMs: 20 * HOUR },
  { service: 'stack-edge:geo', status: 'failed', createdBy: 'ghcr-webhook', reason: 'webhook', from: '1.8.0', to: '1.8.2', ageMs: 28 * HOUR },
  { service: 'stack-web:assets', status: 'canceled', createdBy: 'ivan', reason: 'manual', from: '1.26.2', to: '1.27.1', ageMs: 6 * HOUR },
  { service: 'stack-lab:registry-mirror', status: 'canceled', createdBy: 'auto-policy', reason: 'auto_policy', from: '2', to: '3', ageMs: 33 * HOUR },
]

function serviceIndex(fixture: Fixture, key: string): { stackId: string; serviceId: string; tag: string } | null {
  const [stackId, name] = key.split(':')
  const stack = fixture.stackById[stackId]
  const service = stack?.services.find((item) => item.name === name)
  if (!service) return null
  return { stackId, serviceId: service.id, tag: service.image.tag }
}

/**
 * Appends the realistic world to a fixture that already carries the scene's own
 * stacks and jobs. Ids, digests and timestamps are fixed, so a reviewer's
 * screenshot and the next run show the same screen.
 */
export function withRealisticVolume(fixture: Fixture): Fixture {
  const lastCheckAt = fixture.stacks[0]?.lastCheckAt ?? nowIso(-10 * 60_000)

  for (const spec of STACKS) {
    const services = spec.services.map((service) => volumeService(spec.id, service))
    fixture.stackById[spec.id] = {
      id: spec.id,
      name: spec.name,
      compose: { type: 'path', composeFiles: [`/srv/${spec.name}/compose.yml`], envFile: `/srv/${spec.name}/.env` },
      services,
    }
    fixture.stacks.push({
      id: spec.id,
      name: spec.name,
      status: services.some((service) => service.lifecycleState === 'partial' || service.lifecycleState === 'unknown')
        ? 'degraded'
        : 'healthy',
      services: services.length,
      updates: services.filter((service) => service.candidate != null).length,
      lastCheckAt,
    })
    for (const service of services) {
      fixture.serviceSettingsById[service.id] = service.settings
    }
  }

  for (const [index, spec] of JOBS.entries()) {
    const target = serviceIndex(fixture, spec.service)
    if (!target) continue
    const createdAt = nowIso(-spec.ageMs)
    const startedAt = spec.status === 'queued' ? null : nowIso(-spec.ageMs + 15_000)
    const finishedAt = spec.status === 'running' || spec.status === 'queued' ? null : nowIso(-spec.ageMs + 240_000)
    const id = `job-volume-${String(index + 1).padStart(2, '0')}`
    const item = {
      id,
      type: 'update',
      scope: 'service',
      stackId: target.stackId,
      serviceId: target.serviceId,
      status: spec.status,
      createdBy: spec.createdBy,
      reason: spec.reason,
      createdAt,
      startedAt,
      finishedAt,
      allowArchMismatch: false,
      backupMode: 'inherit',
      summary: { targets: [{ serviceId: target.serviceId, from: spec.from, to: spec.to }] },
      resultReason:
        spec.status === 'success'
          ? { summary: '更新完成', detail: '更新已完成，目标版本已应用。' }
          : spec.status === 'failed'
            ? { summary: '更新失败', detail: '容器启动后健康检查未通过，已保留旧版本。' }
            : spec.status === 'canceled'
              ? { summary: '已取消', detail: '操作被操作员取消。' }
              : null,
    }
    fixture.jobs.push(item)
    fixture.jobById[id] = { ...item, logs: [], logsLastId: 0 }
  }

  return fixture
}
