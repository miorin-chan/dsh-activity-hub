import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'

const require = createRequire(import.meta.url)

let registration: { id: string, factory: (req: (id: string) => unknown) => Record<string, unknown> } | undefined
;(globalThis as Record<string, unknown>).window = {
  __ModuleLoader__: {
    load(entry: { id: string, factory: (req: (id: string) => unknown) => Record<string, unknown> }) {
      registration = entry
    },
  },
}
await import('../client.js')
assert.ok(registration)
assert.equal(registration.id, '@miorin/dsh-activity-hub')

const stubPrimitives = {
  IconClockOutlineMedium: () => null,
  IconEyeOffOutlineMedium: () => null,
  IconLayersOutlineMedium: () => null,
  IconPanelLeftOutlineMedium: () => null,
  IconTriangleRightFillRegular: () => null,
  Switch: () => null,
  Tooltip: ({ children }: { children?: unknown }) => children ?? null,
}

const plugin = registration.factory(id => {
  if (id === '@deepseek-ai/dsh-client-ui-primitives') return stubPrimitives
  return require(id)
}) as {
  inject: string[]
  apply: (ctx: unknown) => void
  ACTIVITY_HUB_SERVICE: string
  isActivityHubV1: (value: unknown) => boolean
  createActivityHub: () => {
    api: {
      version: 1
      surface: { getSnapshot: () => { wide: boolean, popoverOpen: boolean, listVisible: boolean }, subscribe: (fn: () => void) => () => void }
      registerSource: (source: unknown) => () => void
    }
    projection: {
      getSnapshot: () => {
        rows: { key: string, sourceId: string, item: Record<string, unknown> }[]
        total: number
        attentionCount: number
        warningCount: number
        activeCount: number
        tone: string
        keepMounted: boolean
        statuses: { sourceId: string, phase: string, message: string }[]
        overlays: { sourceId: string }[]
      }
      subscribe: (fn: () => void) => () => void
    }
    setWide: (wide: boolean) => void
    setPopoverOpen: (open: boolean) => void
    activate: (sourceId: string, itemId: string, ctx: unknown) => void
    dispose: () => void
  }
  createPreferencesStore: () => {
    getSnapshot: () => { hideWhenEmpty: boolean, defaultExpanded: boolean, autoExpandAttention: boolean }
    subscribe: (fn: () => void) => () => void
    set: (key: string, value: boolean) => boolean
    dispose: () => void
  }
  PREF_KEYS: Record<string, string>
}

function makeObservable<T>(initial: T) {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => value,
    subscribe(fn: () => void) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
    set(next: T) {
      value = next
      for (const fn of listeners) fn()
    },
    listenerCount: () => listeners.size,
  }
}

test('registers service, locale, settings, footer and narrow shortcuts and cleans up symmetrically', () => {
  assert.deepEqual(plugin.inject, ['locale', 'slots', 'layout'])
  const effects: (() => void)[] = []
  const locales = new Map<string, Record<string, Record<string, string>>>()
  const services = new Map<string, unknown>()
  const slots = new Map<string, { opts: Record<string, unknown>, render: unknown }>()

  plugin.apply({
    effect(install: () => () => void) { effects.push(install()) },
    provide(name: string, value: unknown) {
      services.set(name, value)
      return () => { services.delete(name) }
    },
    locale: {
      register(ns: string, labels: Record<string, Record<string, string>>) {
        locales.set(ns, labels)
        return () => { locales.delete(ns) }
      },
    },
    slots: {
      inject: (_name: string, install: () => () => void) => install(),
      register(opts: Record<string, unknown>, render: unknown) {
        slots.set(String(opts.name), { opts, render })
        return () => { slots.delete(String(opts.name)) }
      },
    },
    layout: { toggleSidebar() {} },
  })

  const labels = locales.get('dsh-activity-hub')
  assert.ok(labels)
  assert.equal(Object.keys(labels).length, 8)
  assert.equal(labels.zh.heading, '中控台')
  assert.equal(labels.en.heading, 'Activity hub')
  for (const dict of Object.values(labels)) {
    assert.deepEqual(Object.keys(dict).sort(), Object.keys(labels.en).sort())
  }

  const service = services.get(plugin.ACTIVITY_HUB_SERVICE)
  assert.equal(plugin.isActivityHubV1(service), true)
  assert.equal(slots.get('sidebar.footer.action')?.opts.order, 90)
  assert.equal(slots.get('shell.overlay')?.opts.order, 90)
  assert.equal(slots.get('conversation.session.header.utilities')?.opts.order, 90)
  assert.equal(slots.get('plugins.bundle.config')?.opts.key, '@miorin/dsh-activity-hub')

  for (const dispose of effects.reverse()) dispose()
  assert.equal(locales.size, 0)
  assert.equal(services.size, 0)
  assert.equal(slots.size, 0)
})

test('sorts urgency tiers deterministically (FIFO for attention, newest-first for active) and pins receipts', () => {
  const hub = plugin.createActivityHub()
  hub.setWide(true)

  const approvals = makeObservable([
    { id: 'a2', title: 'Later approval', kindLabel: '审批', urgency: 'attention', timestamp: 200 },
    { id: 'a1', title: 'Earlier approval', kindLabel: '审批', urgency: 'attention', timestamp: 100 },
  ])
  const jobs = makeObservable([
    { id: 'j1', title: 'Older job', kindLabel: '后台', urgency: 'active', timestamp: 100 },
    { id: 'j2', title: 'Newer job', kindLabel: '后台', urgency: 'active', timestamp: 300 },
    { id: 'j3', title: 'Stopping job', kindLabel: '后台', urgency: 'warning', timestamp: 50 },
  ])

  const stopA = hub.api.registerSource({ id: 'approvals', order: 10, items: approvals })
  const stopJ = hub.api.registerSource({ id: 'jobs', order: 20, items: jobs })

  const snap1 = hub.projection.getSnapshot()
  assert.deepEqual(snap1.rows.map(r => r.key), [
    'approvals:a1',
    'approvals:a2',
    'jobs:j3',
    'jobs:j2',
    'jobs:j1',
  ])
  assert.equal(snap1.total, 5)
  assert.equal(snap1.attentionCount, 2)
  assert.equal(snap1.tone, 'warn')

  // Settling a1 into a receipt keeps it pinned at index 0 and drops it from live counts.
  approvals.set([
    { id: 'a1', title: 'Earlier approval', kindLabel: '审批', urgency: 'attention', timestamp: 100, receipt: 'success', meta: '已允许一次' },
    { id: 'a2', title: 'Later approval', kindLabel: '审批', urgency: 'attention', timestamp: 200 },
  ])
  const snap2 = hub.projection.getSnapshot()
  assert.deepEqual(snap2.rows.map(r => r.key), [
    'approvals:a1',
    'approvals:a2',
    'jobs:j3',
    'jobs:j2',
    'jobs:j1',
  ])
  assert.equal(snap2.rows[0].item.interactive, false)
  assert.equal(snap2.rows[0].item.tone, 'success')
  assert.equal(snap2.total, 4)
  assert.equal(snap2.attentionCount, 1)

  stopA()
  const snap3 = hub.projection.getSnapshot()
  assert.equal(snap3.attentionCount, 0)
  assert.equal(snap3.tone, 'warn') // warning job j3 still active

  jobs.set([{ id: 'j2', title: 'Newer job', kindLabel: '后台', urgency: 'active', timestamp: 300 }])
  assert.equal(hub.projection.getSnapshot().tone, 'business')

  stopJ()
  assert.equal(hub.projection.getSnapshot().total, 0)
  assert.equal(hub.projection.getSnapshot().tone, 'neutral')
  hub.dispose()
})

test('lazy-subscribes surface-visible collectors and isolates malformed or throwing sources', () => {
  const hub = plugin.createActivityHub()
  const lazyItems = makeObservable([
    { id: 'job-1', title: 'Build', kindLabel: '后台', urgency: 'active', timestamp: 10 },
  ])
  const lazyStatus = makeObservable({ phase: 'unavailable', message: 'disconnected' })
  const keepMounted = makeObservable(false)

  const stopLazy = hub.api.registerSource({
    id: 'lazy-jobs',
    subscribeWhen: 'surface-visible',
    items: lazyItems,
    status: lazyStatus,
    keepMounted,
  })

  // Collapsed and popover closed: surface-visible source stays disconnected.
  assert.equal(lazyItems.listenerCount(), 0)
  assert.equal(hub.projection.getSnapshot().total, 0)

  // Opening the narrow rail popover wakes the source; closing puts it back to sleep.
  hub.setPopoverOpen(true)
  assert.equal(lazyItems.listenerCount(), 1)
  assert.equal(hub.projection.getSnapshot().total, 1)
  assert.equal(hub.projection.getSnapshot().statuses.length, 1)

  hub.setPopoverOpen(false)
  assert.equal(lazyItems.listenerCount(), 0)
  assert.equal(hub.projection.getSnapshot().total, 0)
  assert.equal(hub.projection.getSnapshot().statuses.length, 0)

  // keepMounted stays active even while collapsed so open overlays survive.
  keepMounted.set(true)
  assert.equal(hub.projection.getSnapshot().keepMounted, true)

  // Reject invalid sources and isolate runtime throws without affecting valid sources.
  hub.setWide(true)
  const noopBad = hub.api.registerSource({ id: '', items: lazyItems })
  noopBad()
  const stopBroken = hub.api.registerSource({
    id: 'broken',
    items: {
      getSnapshot() { throw new Error('boom') },
      subscribe() { return () => {} },
    },
    onActivate() { throw new Error('click boom') },
  })
  assert.equal(hub.projection.getSnapshot().total, 1)
  assert.doesNotThrow(() => hub.activate('broken', 'x', {}))

  // Invalid items inside an array are filtered out cleanly.
  lazyItems.set([
    { id: '', title: 'Bad id', kindLabel: '后台', urgency: 'active', timestamp: 1 },
    { id: 'bad-urgency', title: 'Bad urgency', kindLabel: '后台', urgency: 'unknown', timestamp: 1 } as never,
    { id: 'ok', title: 'Good', kindLabel: '后台', urgency: 'active', timestamp: 2 },
  ])
  assert.deepEqual(hub.projection.getSnapshot().rows.map(r => r.key), ['lazy-jobs:ok'])

  stopBroken()
  stopLazy()
  hub.dispose()
})

test('preferences default to hideWhenEmpty=true, defaultExpanded=false, autoExpandAttention=true and degrade safely', () => {
  const backing = new Map<string, string>()
  ;(globalThis as Record<string, unknown>).window = {
    localStorage: {
      getItem: (k: string) => backing.get(k) ?? null,
      setItem: (k: string, v: string) => { backing.set(k, v) },
    },
  }
  const store = plugin.createPreferencesStore()
  assert.deepEqual(store.getSnapshot(), {
    hideWhenEmpty: true,
    defaultExpanded: false,
    autoExpandAttention: true,
  })
  assert.equal(store.set('hideWhenEmpty', false), true)
  assert.equal(backing.get(plugin.PREF_KEYS.hideWhenEmpty), 'false')
  assert.equal(store.getSnapshot().hideWhenEmpty, false)
  store.dispose()

  // Throwing localStorage returns false without mutating snapshot.
  ;(globalThis as Record<string, unknown>).window = {
    localStorage: {
      getItem() { throw new Error('denied') },
      setItem() { throw new Error('denied') },
    },
  }
  const blocked = plugin.createPreferencesStore()
  assert.equal(blocked.getSnapshot().hideWhenEmpty, true)
  assert.equal(blocked.set('defaultExpanded', true), false)
  assert.equal(blocked.getSnapshot().defaultExpanded, false)
  blocked.dispose()
})
