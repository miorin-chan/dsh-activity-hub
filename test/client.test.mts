import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import type { ActivityActivateContext, ActivityItem, ActivitySourceStatus } from '../src/client/protocol.js'

const require = createRequire(import.meta.url)

type Client = typeof import('../src/client/index.js')
type Registration = { id: string, factory: (req: (id: string) => unknown) => Client }
let registration: Registration | undefined
;(globalThis as Record<string, unknown>).window = {
  __ModuleLoader__: {
    load(entry: Registration) { registration = entry },
  },
}
const bundle = '../client.js'
await import(bundle)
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
})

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

test('registers service, locale, settings, footer, dialog and header pill and cleans up symmetrically', () => {
  assert.deepEqual(plugin.inject, ['locale', 'slots'])
  const effects: (() => void)[] = []
  const locales = new Map<string, Record<string, Record<string, string>>>()
  const services = new Map<string, unknown>()
  const slots = new Map<string, { opts: Record<string, unknown>, render: unknown }>()
  const commands: Record<string, unknown>[] = []
  const effect = (install: () => () => void) => { effects.push(install()) }
  const locale = {
    register(ns: string, labels: Record<string, Record<string, string>>) {
      locales.set(ns, labels)
      return () => { locales.delete(ns) }
    },
    bind: () => (key: string) => key,
  }
  const shortcuts = {
    register(command: Record<string, unknown>) {
      commands.push(command)
      return () => { commands.splice(commands.indexOf(command), 1) }
    },
  }

  plugin.apply({
    effect,
    inject(_deps: readonly string[], install: (scope: unknown) => void) {
      install({ effect, locale, shortcuts })
    },
    provide(name: string, value: unknown) {
      services.set(name, value)
      return () => { services.delete(name) }
    },
    locale,
    slots: {
      inject: (_name: string, install: () => () => void) => install(),
      register(opts: Record<string, unknown>, render: unknown) {
        const key = `${String(opts.name)}#${String(opts.id ?? opts.key)}`
        slots.set(key, { opts, render })
        return () => { slots.delete(key) }
      },
    },
    layout: { toggleSidebar() {} },
  } as unknown as Parameters<Client['apply']>[0])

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
  assert.equal(slots.get('sidebar.footer.action#dsh-activity-hub')?.opts.order, 90)
  assert.equal(slots.get('shell.overlay#dsh-activity-hub'), undefined)
  assert.equal(slots.get('shell.overlay#dsh-activity-hub-dialog')?.opts.order, 90)
  assert.equal(slots.get('conversation.session.header.utilities#dsh-activity-hub')?.opts.order, -80)
  assert.equal(slots.get('plugins.bundle.config#@miorin/dsh-activity-hub')?.opts.key, '@miorin/dsh-activity-hub')

  assert.equal(commands.length, 1)
  const command = commands[0] as {
    id: string
    label: () => string
    defaults: Record<string, unknown>
    regions: string[]
    modals: string[]
    resolve: (context: { modal: string | null, region: string }) => { status: string, run?: () => void }
  }
  const binding = { code: 'KeyE', modifiers: ['primary', 'shift'] }
  assert.equal(command.id, 'activityHub.dialog')
  assert.equal(command.label(), 'dialogCommand')
  assert.deepEqual(command.defaults, {
    'desktop:macos': binding, 'desktop:windows': binding, 'desktop:linux': binding,
    'web:macos': binding, 'web:windows': binding,
  })
  assert.deepEqual(command.regions, ['page', 'editable'])
  assert.deepEqual(command.modals, ['sidebar', 'dsh-global-overlay'])
  assert.equal(typeof command.resolve({ modal: null, region: 'page' }).run, 'function')
  assert.equal(command.resolve({ modal: 'dsh-global-overlay', region: 'editable' }).status, 'handled')
  assert.equal(command.resolve({ modal: 'sidebar', region: 'page' }).status, 'handled')
  assert.equal(command.resolve({ modal: 'other', region: 'page' }).status, 'pass')
  assert.equal(command.resolve({ modal: null, region: 'terminal' }).status, 'pass')

  for (const dispose of effects.reverse()) dispose()
  assert.equal(locales.size, 0)
  assert.equal(services.size, 0)
  assert.equal(slots.size, 0)
  assert.equal(commands.length, 0)
})

test('the footer row wraps in the collapsed rail too, so the badge stacks instead of overflowing 56px', async () => {
  const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  assert.match(source, /> \.dah\[data-wide\]\)\s*\{\s*flex-wrap:\s*wrap;/)
  assert.doesNotMatch(source, /\.dah\[data-wide="true"\]\)\s*\{\s*flex-wrap/)
})

test('a rejected shortcut registration keeps the sidebar hub and the dialog slot', () => {
  const warnings: unknown[] = []
  const warn = console.warn
  console.warn = (...args: unknown[]) => { warnings.push(args[0]) }
  const ids: string[] = []
  const stops: (() => void)[] = []
  try {
    plugin.apply({
      effect: (install: () => () => void) => { const stop = install(); stops.push(stop); return stop },
      inject(_deps: readonly string[], install: (scope: unknown) => void) {
        install({
          effect: (install: () => () => void) => install(),
          locale: { bind: () => (key: string) => key },
          shortcuts: { register() { throw new Error('Conflicting shortcut defaults') } },
        })
      },
      provide: () => () => {},
      locale: { register: () => () => {} },
      slots: {
        inject: (_name: string, install: () => () => void) => install(),
        register: (opts: Record<string, unknown>) => { ids.push(String(opts.id ?? opts.key)); return () => {} },
      },
      layout: { toggleSidebar() {} },
    } as unknown as Parameters<Client['apply']>[0])
  } finally {
    console.warn = warn
    for (const stop of stops.reverse()) stop()
  }
  assert.deepEqual(ids, [
    '@miorin/dsh-activity-hub', 'dsh-activity-hub-dialog', 'dsh-activity-hub', 'dsh-activity-hub',
  ])
  assert.equal(warnings.length, 1)
})

test('a brand-colored question remains a pending request alongside an approval', () => {
  const hub = plugin.createActivityHub()
  const items = makeObservable<ActivityItem[]>([
    { id: 'a', title: 'Tool', kindLabel: '审批', urgency: 'attention', timestamp: 2 },
    { id: 'q', title: 'Choose', kindLabel: '待回答', urgency: 'attention', tone: 'brand', timestamp: 1 },
  ])
  const stop = hub.api.registerSource({ id: 'requests', items })
  const snap = hub.projection.getSnapshot()
  assert.deepEqual(snap.rows.map(r => r.item.tone), ['brand', 'warn'])
  assert.deepEqual(snap.attentionKeys, ['requests:q', 'requests:a'])
  assert.equal(snap.tone, 'warn')
  stop()
})

test('sorts urgency tiers deterministically (FIFO for attention, newest-first for active) and pins receipts', () => {
  const hub = plugin.createActivityHub()
  hub.setWide(true)

  const a1: ActivityItem = { id: 'a1', title: 'Earlier approval', kindLabel: '审批', urgency: 'attention', timestamp: 100 }
  const a2 = { ...a1, id: 'a2', timestamp: 200 }
  const approvals = makeObservable([a2, a1])
  const jobs = makeObservable<ActivityItem[]>([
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
  assert.deepEqual(snap1.attentionKeys, ['approvals:a1', 'approvals:a2'])
  assert.equal(snap1.tone, 'warn')

  // A receipt at a nonzero position must not be prepended or counted.
  approvals.set([{ ...a2, receipt: 'success', meta: '已允许一次' }, a1])
  const snap2 = hub.projection.getSnapshot()
  assert.deepEqual(snap2.rows.map(r => r.key), snap1.rows.map(r => r.key))
  assert.equal(snap2.rows[1].item.interactive, false)
  assert.equal(snap2.rows[1].item.tone, 'success')
  assert.equal(snap2.total, 4)
  assert.deepEqual(snap2.attentionKeys, ['approvals:a1'])

  stopA()
  const snap3 = hub.projection.getSnapshot()
  assert.deepEqual(snap3.attentionKeys, [])
  assert.equal(snap3.tone, 'warn') // warning job j3 still active

  jobs.set(jobs.getSnapshot().filter(job => job.id === 'j2'))
  assert.equal(hub.projection.getSnapshot().tone, 'business')

  stopJ()
  assert.equal(hub.projection.getSnapshot().total, 0)
  assert.equal(hub.projection.getSnapshot().tone, 'neutral')
  hub.dispose()
})

test('lazy-subscribes surface-visible collectors and isolates malformed or throwing sources', () => {
  const hub = plugin.createActivityHub()
  const lazyItems = makeObservable<ActivityItem[]>([
    { id: 'job-1', title: 'Build', kindLabel: '后台', urgency: 'active', timestamp: 10 },
  ])
  const lazyStatus = makeObservable<ActivitySourceStatus>({ phase: 'unavailable', message: 'disconnected' })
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
  assert.doesNotThrow(() => hub.activate('broken', 'x', {} as ActivityActivateContext))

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

test('the rail can wake a lazy source even when empty sections hide, without caching its count', () => {
  const hub = plugin.createActivityHub()
  const rail = () => plugin.footerState(hub.projection.getSnapshot(), false, true)
  const job: ActivityItem = { id: 'build', title: 'Build', kindLabel: 'Job', urgency: 'active', timestamp: 1 }
  const items = makeObservable<ActivityItem[]>([])
  const status = makeObservable<ActivitySourceStatus>({ phase: 'loading', message: 'Loading' })
  assert.equal(rail().hidden, true)
  const remove = hub.api.registerSource({ id: 'jobs', subscribeWhen: 'surface-visible', items, status })
  const unknown = { empty: false, hidden: false, count: undefined }
  assert.deepEqual(rail(), unknown)
  assert.equal(items.listenerCount(), 0)
  hub.setWide(true)
  items.set([job])
  status.set({ phase: 'ready' })
  assert.equal(plugin.footerState(hub.projection.getSnapshot(), true, true).count, 1)
  hub.setWide(false)
  assert.deepEqual(rail(), unknown)
  assert.equal(status.listenerCount(), 0)
  const stopApproval = hub.api.registerSource({
    id: 'inbox', items: makeObservable<ActivityItem[]>([{ ...job, urgency: 'attention' }]),
  })
  assert.equal(rail().count, 1)
  assert.equal(hub.projection.getSnapshot().tone, 'warn')
  stopApproval()
  items.set([])
  status.set({ phase: 'loading', message: 'Loading' })
  hub.setPopoverOpen(true)
  assert.deepEqual(rail(), unknown)
  status.set({ phase: 'unavailable', message: 'Offline' })
  assert.deepEqual(rail(), unknown)
  status.set({ phase: 'ready' })
  assert.deepEqual(rail(), { empty: true, hidden: false, count: 0 })
  hub.setPopoverOpen(false)
  assert.deepEqual(rail(), unknown)
  hub.setWide(true)
  assert.equal(plugin.footerState(hub.projection.getSnapshot(), true, true).hidden, true)
  hub.setWide(false)
  remove()
  assert.equal(rail().hidden, true)
  assert.equal(plugin.footerState(hub.projection.getSnapshot(), false, false).hidden, false)
  hub.dispose()
})

test('detached feeds ignore late notifications and stale disposers cannot remove a replacement', () => {
  const hub = plugin.createActivityHub()
  const job: ActivityItem = { id: 'build', title: 'Build', kindLabel: 'Job', urgency: 'active', timestamp: 1 }
  let late!: () => void
  const remove = hub.api.registerSource({
    id: 'jobs', subscribeWhen: 'surface-visible',
    items: {
      getSnapshot: () => [job],
      subscribe(fn) { late = fn; return () => { throw new Error('disconnect failed') } },
    },
  })
  hub.setWide(true)
  hub.setWide(false)
  late()
  assert.equal(hub.projection.getSnapshot().total, 0)
  const replacement = makeObservable([job])
  hub.api.registerSource({ id: 'jobs', items: replacement })
  remove()
  assert.equal(hub.projection.getSnapshot().total, 1)
  hub.dispose()
  assert.equal(replacement.listenerCount(), 0)
})

const pendingItem: ActivityItem = { id: 'same', title: 'Question', kindLabel: 'Question', urgency: 'attention', timestamp: 20 }

test('four collectors refreshing unchanged session data keep both snapshots and live actions intact', () => {
  const hub = plugin.createActivityHub()
  hub.setWide(true)
  const sources = ['approval', 'question', 'proposal', 'jobs'].map(id => {
    const items = makeObservable<ActivityItem[]>([])
    hub.api.registerSource({ id, items, subscribeWhen: id === 'jobs' ? 'surface-visible' : 'always' })
    return items
  })
  const [, questions, , jobs] = sources
  const feed = hub.api.feed!
  let views = 0, feeds = 0
  hub.projection.subscribe(() => { views++ })
  feed.subscribe(() => { feeds++ })
  const refresh = () => {
    const view = hub.projection.getSnapshot()
    const published = feed.getSnapshot()
    for (const items of sources) items.set(items.getSnapshot().map(item => ({ ...item })))
    assert.equal(hub.projection.getSnapshot(), view)
    assert.equal(feed.getSnapshot(), published)
  }
  refresh()
  assert.deepEqual([views, feeds], [0, 0])
  jobs.set([{ ...pendingItem, urgency: 'active', interactive: false }])
  refresh()
  assert.deepEqual([views, feeds], [1, 1])
  questions.set([pendingItem])
  const request = feed.getSnapshot().rows[0].item
  const job = feed.getSnapshot().rows[1].item
  refresh()
  assert.equal(feed.getSnapshot().rows[0].item, request)
  assert.deepEqual([views, feeds], [2, 2])
  hub.setWide(false)
  refresh()
  assert.deepEqual([views, feeds], [3, 3])
  hub.setWide(true)
  assert.notEqual(feed.getSnapshot().rows[1].item, job)
  assert.equal(feed.getSnapshot().rows[0].item, request)
  hub.dispose()
})

test('only an equivalent live row can keep its activation and menu identity', () => {
  const hub = plugin.createActivityHub()
  const items = makeObservable([pendingItem])
  const calls: string[] = []
  const source = {
    id: 'requests', items,
    onActivate: () => { calls.push('open') },
    onContextMenu: () => { calls.push('menu') },
  }
  hub.api.registerSource(source)
  const current = () => hub.api.feed!.getSnapshot().rows[0].item
  const invoke = (item: ActivityItem) => {
    hub.api.activate!(source.id, item.id, {
      rowElement: {} as HTMLButtonElement, event: {} as MouseEvent, surface: 'overlay',
    }, item)
    hub.contextMenu(source.id, item.id, {} as ActivityActivateContext, item)
  }
  const first = current()
  items.set([{ ...pendingItem, active: false, current: false, interactive: true, tone: 'warn' }])
  invoke(first)
  assert.deepEqual(calls, ['open', 'menu'])
  for (const change of [
    { id: 'new' }, { title: 'Renamed' }, { kindLabel: 'Review' }, { subtitle: 'Source' }, { meta: 'Draft' },
    { urgency: 'warning' }, { tone: 'brand' }, { timestamp: 21 }, { interactive: false }, { active: true },
    { current: true }, { receipt: 'success' }, { tooltip: 'Details' }, { ariaHasPopup: 'dialog' }, { sessionId: 'other' },
  ] satisfies Partial<ActivityItem>[]) {
    const before = current()
    items.set([{ ...pendingItem, ...change }])
    assert.notEqual(current(), before)
    invoke(before)
    items.set([pendingItem])
    invoke(before)
  }
  const removed = current()
  items.set([])
  items.set([pendingItem])
  invoke(removed)
  const replaced = current()
  hub.api.registerSource(source)
  invoke(replaced)
  assert.deepEqual(calls, ['open', 'menu'])
  invoke(current())
  assert.deepEqual(calls, ['open', 'menu', 'open', 'menu'])
  hub.dispose()
})

test('status, overlay retention and expansion update the footer independently of the row feed', () => {
  const hub = plugin.createActivityHub()
  const status = makeObservable<ActivitySourceStatus>({ phase: 'loading', message: 'Loading' })
  const keepMounted = makeObservable(false)
  hub.api.registerSource({ id: 'jobs', items: makeObservable([pendingItem]), status, keepMounted })
  const feed = hub.api.feed!
  const initial = feed.getSnapshot()
  let views = 0
  hub.projection.subscribe(() => { views++ })
  let feeds = 0
  feed.subscribe(() => { feeds++ })
  status.set({ phase: 'loading', message: 'Loading' })
  keepMounted.set(false)
  assert.equal(views, 0)
  status.set({ phase: 'unavailable', message: 'Offline' })
  assert.equal(hub.projection.getSnapshot().statuses[0].message, 'Offline')
  status.set({ phase: 'unavailable', message: 'Retrying' })
  assert.equal(hub.projection.getSnapshot().statuses[0].message, 'Retrying')
  status.set({ phase: 'ready' })
  assert.equal(hub.projection.getSnapshot().incomplete, false)
  keepMounted.set(true)
  assert.equal(hub.projection.getSnapshot().keepMounted, true)
  const release = hub.api.suppressAutoExpand!()
  release()
  assert.equal(views, 6)
  assert.equal(feeds, 0)
  assert.equal(feed.getSnapshot(), initial)
  hub.dispose()
})

test('info rows count like other items without triggering attention, even on the current page', () => {
  const hub = plugin.createActivityHub()
  const view = hub.projection.getSnapshot
  const item = { ...pendingItem, urgency: 'info' as const, current: true }
  const items = makeObservable<ActivityItem[]>([item])
  hub.api.registerSource({ id: 'sessions', items })
  for (const wide of [true, false]) {
    assert.deepEqual(plugin.footerState(view(), wide, true), { empty: false, hidden: false, count: 1 })
  }
  assert.equal(view().rows[0].item.current, true)
  items.set([
    { ...item, id: 'recent', timestamp: 22 },
    { ...item, id: 'notice', timestamp: 21, current: false, interactive: false },
    { ...item, id: 'old', timestamp: 10, current: false },
    { ...item, id: 'active', urgency: 'active', timestamp: 1, current: false },
    { ...item, id: 'warning', urgency: 'warning', timestamp: 2, current: false },
  ])
  assert.deepEqual(view().rows.map(r => r.item.id), ['warning', 'active', 'recent', 'notice', 'old'])
  assert.equal(view().total, 5)
  assert.equal(view().attentionRevision, 0)
  items.set([{ ...item, urgency: 'attention' }])
  assert.equal(view().total, 1)
  assert.equal(view().attentionRevision, 1)
  assert.deepEqual(view().attentionKeys, ['sessions:same'])
  items.set([item])
  assert.equal(view().attentionRevision, 1)
  assert.equal(view().total, 1)
  items.set([{ ...item, receipt: 'success' }])
  assert.deepEqual(plugin.footerState(view(), true, true), { empty: false, hidden: false, count: 0 })
  assert.deepEqual(hub.api.feed!.getSnapshot().rows, view().rows)
  assert.deepEqual(hub.api.feed!.getSnapshot().attentionKeys, [])
  hub.dispose()
})

test('context menus validate row identity, interactivity, and source ownership before dispatch', () => {
  const hub = plugin.createActivityHub()
  const view = hub.projection.getSnapshot
  const items = makeObservable<ActivityItem[]>([pendingItem])
  let calls = 0
  const source = { id: 'sessions', items,
    onContextMenu() { calls++; throw new Error('bad collector') } }
  const stop = hub.api.registerConditionalSource!(source, ['legacy'])
  const current = () => view().rows[0].item
  const open = (item: ActivityItem) => hub.contextMenu(source.id, item.id, {} as ActivityActivateContext, item)
  const first = current()
  assert.equal(open(first), true)
  assert.equal(calls, 1)
  items.set([{ ...pendingItem, interactive: false }])
  assert.equal(open(current()), false)
  items.set([{ ...pendingItem, receipt: 'success' }])
  assert.equal(open(current()), false)
  items.set([pendingItem])
  assert.equal(open(first), false)
  const before = current()
  const release = hub.api.registerSource({ id: 'legacy', items: makeObservable([]) })
  assert.equal(view().rows.length, 0)
  assert.equal(open(before), false)
  release()
  assert.equal(view().rows.length, 1)
  assert.equal(open(before), false)
  const replacement = current()
  hub.api.registerSource({ ...source, onContextMenu: async () => { calls++; throw new Error('async failure') } })
  stop()
  assert.equal(open(replacement), false)
  assert.equal(open(current()), true)
  const last = current()
  hub.dispose()
  assert.equal(open(last), false)
  assert.equal(view().rows.length, 0)
  assert.equal(calls, 2)
})

for (const legacyFirst of [true, false]) {
  test(`conditional registration hands off atomically, legacy first: ${legacyFirst}`, () => {
    const hub = plugin.createActivityHub()
    const modern = makeObservable([pendingItem])
    const legacy = makeObservable([pendingItem])
    const status = makeObservable<ActivitySourceStatus>({ phase: 'unavailable', message: 'offline' })
    const keepMounted = makeObservable(true)
    const clicks: string[] = []
    const snapshots: string[][] = []
    const view = hub.projection.getSnapshot
    hub.projection.subscribe(() => snapshots.push(view().rows.map(row => row.sourceId)))
    const registerLegacy = () => hub.api.registerSource({ id: 'legacy', items: legacy })
    const registerModern = () => hub.api.registerConditionalSource!({
      id: 'new', items: modern, status, keepMounted, renderOverlay: () => null,
      onActivate: id => clicks.push(id),
    }, ['legacy'])
    const [stopLegacy, stopModern] = legacyFirst ? [registerLegacy(), registerModern()]
      : [registerModern(), registerLegacy()].reverse()
    const activate = () => hub.activate('new', 'same', {} as ActivityActivateContext)
    assert.deepEqual(snapshots, [[legacyFirst ? 'legacy' : 'new'], ['legacy']])
    assert.deepEqual([modern, keepMounted, status].map(s => s.listenerCount()), [0, 0, 0])
    assert.equal(view().total, 1)
    assert.equal(view().attentionKeys.length, 1)
    assert.equal(view().keepMounted, false)
    assert.equal(view().overlays.length + view().statuses.length, 0)
    activate()
    const release = registerLegacy()
    stopLegacy() // stale disposer must not release the replacement
    assert.equal(modern.listenerCount(), 0)
    legacy.set([]) // registration owns the category even while empty
    assert.equal(view().total, 0)
    modern.set([{ ...pendingItem, title: 'Updated while suppressed' }])
    release()
    assert.equal(view().rows[0].item.title, 'Updated while suppressed')
    assert.equal(view().overlays.length, 1)
    assert.equal(view().statuses.length, 1)
    assert.equal(view().keepMounted, true)
    activate()
    assert.deepEqual(clicks, ['same'])
    assert.deepEqual(snapshots.slice(2), [['legacy'], [], ['new']])
    stopModern()
    assert.deepEqual([modern, keepMounted, status].map(s => s.listenerCount()), [0, 0, 0])
    hub.dispose()
  })
}

test('suppression survives lazy reconnects, multiple blockers, invalid and stale replacements', () => {
  const hub = plugin.createActivityHub()
  const items = makeObservable([pendingItem])
  let activated = 0
  const source = { id: 'new', items, subscribeWhen: 'surface-visible' as const, onActivate: () => activated++ }
  const blockers = ['first', 'second']
  hub.api.registerConditionalSource!(source, blockers)
  blockers.length = 0
  hub.setWide(true)
  const old = hub.projection.getSnapshot().rows[0].item
  hub.api.registerConditionalSource!(source, ['new'])()
  assert.equal(hub.projection.getSnapshot().total, 1)
  const a = hub.api.registerSource({ id: 'first', items: makeObservable([]) })
  const b = hub.api.registerSource({ id: 'second', items: makeObservable([]) })
  hub.setWide(false)
  hub.setPopoverOpen(true)
  a()
  assert.equal(hub.projection.getSnapshot().hasLazySource, false)
  assert.equal(items.listenerCount(), 0)
  b()
  assert.equal(items.listenerCount(), 1)
  hub.activate('new', 'same', {} as ActivityActivateContext, old)
  assert.equal(activated, 0)
  hub.dispose()
  assert.equal(items.listenerCount(), 0)
})

test('changing owners does not reopen a collapsed list, but a new waiting request does', () => {
  const hub = plugin.createActivityHub()
  const items = makeObservable([pendingItem])
  const revision = () => hub.projection.getSnapshot().attentionRevision
  hub.api.registerConditionalSource!({ id: 'new', items }, ['legacy'])
  const before = revision()
  const stop = hub.api.registerSource({ id: 'legacy', items })
  assert.equal(revision(), before)
  stop()
  assert.equal(revision(), before)
  items.set([{ ...pendingItem, id: 'different' }])
  assert.equal(revision(), before + 1)
  hub.dispose()
})

test('a blocker registered during subscription never publishes both sources', () => {
  const hub = plugin.createActivityHub()
  let stopped = 0
  const totals: number[] = []
  hub.projection.subscribe(() => totals.push(hub.projection.getSnapshot().total))
  hub.api.registerConditionalSource!({ id: 'new', items: {
    subscribe() {
      hub.api.registerSource({ id: 'legacy', items: makeObservable([pendingItem]) })
      return () => { stopped++ }
    },
    getSnapshot: () => [pendingItem],
  } }, ['legacy'])
  assert.deepEqual(totals, [1])
  assert.equal(stopped, 1)
  assert.equal(hub.projection.getSnapshot().rows[0].sourceId, 'legacy')
  hub.dispose()
})

test('persists preferences and preserves defaults when storage fails', () => {
  const backing = new Map<string, string>()
  ;(globalThis as Record<string, unknown>).window = {
    localStorage: {
      getItem: (k: string) => backing.get(k) ?? null,
      setItem: (k: string, v: string) => { backing.set(k, v) },
    },
  }
  const store = plugin.createPreferencesStore()
  assert.deepEqual(store.getSnapshot(), {
    hideWhenEmpty: false,
    defaultExpanded: true,
    autoExpandAttention: true,
  })
  assert.equal(store.set('hideWhenEmpty', true), true)
  assert.equal(store.set('defaultExpanded', false), true)
  assert.equal(store.set('autoExpandAttention', false), true)
  assert.equal(backing.get(plugin.PREF_KEYS.hideWhenEmpty), 'true')
  const restored = plugin.createPreferencesStore()
  assert.deepEqual(restored.getSnapshot(), { hideWhenEmpty: true, defaultExpanded: false, autoExpandAttention: false })
  restored.dispose()
  store.dispose()

  // Throwing localStorage returns false without mutating snapshot.
  ;(globalThis as Record<string, unknown>).window = {
    localStorage: {
      getItem() { throw new Error('denied') },
      setItem() { throw new Error('denied') },
    },
  }
  const blocked = plugin.createPreferencesStore()
  assert.equal(blocked.getSnapshot().hideWhenEmpty, false)
  assert.equal(blocked.set('defaultExpanded', false), false)
  assert.equal(blocked.getSnapshot().defaultExpanded, true)
  blocked.dispose()
})

test('exposes read-only feed with sessionId, overlay activate with focusFallback, and ref-counted autoExpand suppression', () => {
  const hub = plugin.createActivityHub()
  assert.ok(hub.api.feed)
  assert.equal(typeof hub.api.activate, 'function')
  assert.equal(typeof hub.api.suppressAutoExpand, 'function')

  let feedUpdates = 0
  const unsubFeed = hub.api.feed!.subscribe(() => { feedUpdates += 1 })
  const activated: Array<{ id: string, surface: string }> = []
  const items = makeObservable<ActivityItem[]>([
    { id: 'req-1', title: 'Run bash', kindLabel: '审批', urgency: 'attention', timestamp: 10, sessionId: 'sess-alpha' },
    { id: 'req-blank', title: 'Ask', kindLabel: '待回答', urgency: 'attention', timestamp: 20, sessionId: '   ' },
    { id: 'ro-1', title: 'Read-only', kindLabel: '后台', urgency: 'active', timestamp: 30, interactive: false },
  ])
  const stopSource = hub.api.registerSource({
    id: 'requests',
    items,
    onActivate(id, ctx) { activated.push({ id, surface: ctx.surface }) },
  })

  const snap = hub.api.feed!.getSnapshot()
  assert.equal(feedUpdates, 1)
  assert.deepEqual(snap.attentionKeys, ['requests:req-1', 'requests:req-blank'])
  assert.equal(snap.rows[0].item.sessionId, 'sess-alpha')
  assert.equal(snap.rows[1].item.sessionId, undefined)

  // Activate via external overlay surface with focusFallback
  let fallbackCalls = 0
  const fakeButton = {} as HTMLButtonElement
  const fakeEvent = { detail: 1, clientX: 900, clientY: 300 } as MouseEvent
  hub.api.activate!('requests', 'req-1', {
    rowElement: fakeButton,
    event: fakeEvent,
    surface: 'overlay',
    focusFallback: () => { fallbackCalls += 1 },
  }, snap.rows[0].item)
  assert.deepEqual(activated, [{ id: 'req-1', surface: 'overlay' }])
  assert.equal(hub.runFocusFallback(), true)
  assert.equal(fallbackCalls, 1)
  // Second invocation is consumed (no duplicate focus steal)
  assert.equal(hub.runFocusFallback(), false)

  // Rejected cases: non-interactive item, stale item reference, missing rowElement
  hub.api.activate!('requests', 'ro-1', { rowElement: fakeButton, event: fakeEvent, surface: 'overlay' })
  hub.api.activate!('requests', 'req-1', { rowElement: fakeButton, event: fakeEvent, surface: 'overlay' }, { ...snap.rows[0].item })
  hub.api.activate!('requests', 'req-1', { rowElement: undefined as unknown as HTMLButtonElement, event: fakeEvent, surface: 'overlay' })
  assert.equal(activated.length, 1)

  // Sidebar activation clears any pending external focusFallback
  hub.api.activate!('requests', 'req-1', {
    rowElement: fakeButton,
    event: fakeEvent,
    surface: 'overlay',
    focusFallback: () => { fallbackCalls += 1 },
  })
  hub.activate('requests', 'req-1', {
    rowElement: fakeButton,
    event: fakeEvent,
    surface: 'sidebar',
    closePopover() {},
    focusHeading() {},
  })
  assert.equal(hub.runFocusFallback(), false)
  assert.equal(fallbackCalls, 1)

  // Reference-counted suppressAutoExpand with idempotent disposers
  assert.equal(hub.projection.getSnapshot().autoExpandSuppressed, false)
  const releaseA = hub.api.suppressAutoExpand!()
  const releaseB = hub.api.suppressAutoExpand!()
  assert.equal(hub.projection.getSnapshot().autoExpandSuppressed, true)
  releaseA()
  releaseA() // idempotent
  assert.equal(hub.projection.getSnapshot().autoExpandSuppressed, true)
  releaseB()
  assert.equal(hub.projection.getSnapshot().autoExpandSuppressed, false)

  const updatesBeforeUnsubscribe = feedUpdates
  unsubFeed()
  stopSource()
  assert.equal(feedUpdates, updatesBeforeUnsubscribe)
  assert.deepEqual(hub.api.feed!.getSnapshot().rows, [])
  hub.dispose()
})

test('the dialog is a list surface that owns the overlays it opens and hands them back on close', () => {
  const hub = plugin.createActivityHub()
  const items = makeObservable<ActivityItem[]>([
    { id: 'job', title: 'Build', kindLabel: '后台', urgency: 'active', timestamp: 1 },
  ])
  const activated: ActivityActivateContext[] = []
  const menus: ActivityActivateContext[] = []
  hub.api.registerSource({
    id: 'jobs', subscribeWhen: 'surface-visible', items,
    renderOverlay: () => null,
    onActivate: (_id, context) => { activated.push(context) },
    onContextMenu: (_id, context) => { menus.push(context) },
  })
  const view = () => hub.projection.getSnapshot()
  const feed = () => hub.api.feed!.getSnapshot()
  const surface = () => hub.api.surface.getSnapshot()
  const row = () => view().rows[0]
  let closed = 0
  const context = (surface: ActivityActivateContext['surface']): ActivityActivateContext => ({
    rowElement: {} as HTMLButtonElement, event: {} as MouseEvent, surface,
    closePopover: () => { closed++ },
    focusHeading() {},
  })

  // Collapsed sidebar, dialog closed: a lazy source stays disconnected.
  assert.equal(items.listenerCount(), 0)
  assert.equal(surface().listVisible, false)

  hub.setDialogOpen(true)
  assert.deepEqual([surface().dialogOpen, surface().listVisible], [true, true])
  assert.equal(items.listenerCount(), 1)
  assert.equal(view().total, 1)
  const published = feed()

  // Activation from the dialog moves overlay ownership without republishing the row feed.
  hub.activate('jobs', 'job', context('overlay'), row().item, 'dialog')
  assert.deepEqual(activated.map(entry => entry.surface), ['overlay'])
  assert.equal(view().overlayOwner, 'dialog')
  assert.equal(feed(), published)
  activated[0].closePopover()
  assert.equal(closed, 1)

  // A context menu opens in place: its closePopover must not dismiss the dialog.
  assert.equal(hub.contextMenu('jobs', 'job', context('overlay'), row().item, 'dialog'), true)
  assert.equal(view().overlayOwner, 'dialog')
  menus[0].closePopover()
  assert.equal(closed, 1)

  // The sidebar and external surfaces take ownership back for their own overlays.
  hub.activate('jobs', 'job', context('sidebar'), row().item)
  assert.equal(view().overlayOwner, 'footer')
  hub.activate('jobs', 'job', context('overlay'), row().item, 'dialog')
  hub.api.activate!('jobs', 'job', { rowElement: {} as HTMLButtonElement, event: {} as MouseEvent, surface: 'overlay' })
  assert.equal(view().overlayOwner, 'footer')
  assert.equal(activated.length, 4)

  // Closing the dialog hands a still-open overlay to the sidebar surfaces and puts lazy sources to sleep.
  hub.activate('jobs', 'job', context('overlay'), row().item, 'dialog')
  assert.equal(view().overlayOwner, 'dialog')
  hub.setDialogOpen(false)
  assert.equal(view().overlayOwner, 'footer')
  assert.deepEqual([surface().dialogOpen, surface().listVisible], [false, false])
  assert.equal(items.listenerCount(), 0)
  assert.equal(view().total, 0)
  hub.dispose()
})
