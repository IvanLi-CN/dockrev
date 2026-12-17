import { describe, expect, test } from 'bun:test'

import { buildFixture } from '../src/mock/dockrevMockApi/fixturesMisc'
import { withRealisticVolume } from '../src/mock/dockrevMockApi/fixturesVolume'
import { applyDemoShareStateToSearchParams, defaultShareState, readDemoShareState } from '../src/demo/scenes'

const ADDED_STACKS = ['stack-edge', 'stack-web', 'stack-data', 'stack-observe', 'stack-media', 'stack-lab']

function serviceIds(fixture: ReturnType<typeof buildFixture>) {
  return Object.values(fixture.stackById).flatMap((stack) => stack.services.map((service) => service.id))
}

describe('demo data volume preset', () => {
  test('the realistic volume extends the scene fixture instead of replacing it', () => {
    const fixture = buildFixture('settings-configured')
    const before = JSON.parse(JSON.stringify(fixture.stacks)) as typeof fixture.stacks

    const realistic = withRealisticVolume(fixture)

    expect(realistic.stacks.length).toBe(before.length + 6)
    expect(realistic.stacks.slice(0, before.length)).toEqual(before)
    // The deep-linked scenes keep working: their anchors still hold the same services.
    expect(realistic.stackById['stack-prod'].services.map((service) => service.id)).toEqual([
      'svc-prod-api',
      'svc-prod-web',
      'svc-prod-worker',
    ])
  })

  test('every added stack agrees with its own detail, and every service id is unique', () => {
    const fixture = withRealisticVolume(buildFixture('settings-configured'))
    const ids = serviceIds(fixture)

    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ADDED_STACKS) {
      const stack = fixture.stacks.find((item) => item.id === id)
      const detail = fixture.stackById[id]
      expect(stack).toBeDefined()
      expect(detail).toBeDefined()
      expect(stack?.services).toBe(detail.services.length)
      expect(stack?.updates).toBe(detail.services.filter((service) => service.candidate != null).length)
    }
    expect(ids.length).toBe(31)
  })

  test('added jobs point at real services and stay reachable through jobById', () => {
    const fixture = withRealisticVolume(buildFixture('settings-configured'))
    const ids = new Set(serviceIds(fixture))
    const added = fixture.jobs.filter((job) => job.id.startsWith('job-volume-'))

    expect(fixture.jobs.length).toBe(30)
    expect(added.length).toBe(23)
    expect(new Set(fixture.jobs.map((job) => job.id)).size).toBe(fixture.jobs.length)
    for (const job of added) {
      expect(fixture.jobById[job.id]).toBeDefined()
      expect(job.serviceId && ids.has(job.serviceId)).toBe(true)
    }
    expect(added.filter((job) => job.status === 'running').length).toBe(3)
    expect(added.filter((job) => job.status === 'failed').length).toBe(4)
  })

  test('a seeded service carries a stable digest, so screenshots do not drift', () => {
    const first = withRealisticVolume(buildFixture('settings-configured'))
    const second = withRealisticVolume(buildFixture('settings-configured'))
    const digestOf = (fixture: ReturnType<typeof buildFixture>) =>
      fixture.stackById['stack-edge'].services.map((service) => service.image.digest)

    expect(digestOf(first)).toEqual(digestOf(second))
    for (const digest of digestOf(first)) expect(digest).toMatch(/^sha256:[0-9a-f]{64}$/)
  })
})

describe('demo data volume in the share contract', () => {
  test('defaults to the sample data and keeps the choice through the URL', () => {
    const base = defaultShareState('services')
    expect(base.volume).toBe('sample')

    const parsed = readDemoShareState(new URL('https://demo.test/services?demo=services&d_volume=realistic'))
    expect(parsed.volume).toBe('realistic')

    const params = new URLSearchParams()
    applyDemoShareStateToSearchParams(params, parsed)
    expect(params.get('d_volume')).toBe('realistic')

    const cleared = new URLSearchParams()
    applyDemoShareStateToSearchParams(cleared, { ...parsed, volume: 'sample' })
    expect(cleared.get('d_volume')).toBeNull()
  })

  test('an unknown volume falls back to the sample data', () => {
    const parsed = readDemoShareState(new URL('https://demo.test/services?demo=services&d_volume=huge'))
    expect(parsed.volume).toBe('sample')
  })
})
