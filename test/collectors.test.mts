import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { getOverlayManager } from '@miorin/dsh-global-overlay'
import {
  assertEightLocaleParity,
  createObservableSource,
  createTestContext,
  installDomEnvironment,
  loadClientBundle,
} from '@miorin/dsh-plugin-test-kit'
import { callArguments, createInbox, operation } from '../src/client/collectors/approval/inbox.ts'
import { JOBS_PATH } from '../src/lib/jobs.ts'
import { SUBPLUGINS_PATH } from '../src/lib/subplugins.ts'

type Client = typeof import('../src/client/index.js')
const bundle = loadClientBundle<Client>(new URL('../client.js', import.meta.url), {
  expectedId: '@miorin/dsh-activity-hub',
  primitiveOverrides: { StateDot: () => null, MarkdownText: () => null },
})
const plugin = bundle.plugin

async function flushMicrotasks(turns = 6): Promise<void> {
  for (let i = 0; i < turns; i += 1) await Promise.resolve()
}

function approvalFixture() {
  const inner = createObservableSource(new Map())
  const listeners = new Set<() => void>()
  const source = {
    getSnapshot: () => inner.getSnapshot(),
    subscribe(fn: () => void) {
      listeners.add(fn)
      const unsubscribe = inner.subscribe(fn)
      return () => {
        listeners.delete(fn)
        unsubscribe()
      }
    },
    get listenerCount() {
      return inner.listenerCount
    },
  }
  const answers: unknown[] = []
  function publish(...entries: ReturnType<typeof request>[]) {
    inner.publish(new Map(entries.map(p => [p.sessionId, p])))
  }
  const request = (sessionId = 'a') => ({
    kind: 'approval', key: 'reusable', sessionId, callId: 'call', toolName: 'bash', answerable: true,
    async answer(choice: string) { this.answerable = false; answers.push([this, choice]); publish() },
  })
  return { source, listeners, answers, publish, request }
}

function setupTransport(t: TestContext, initialSubplugins: string[] = []) {
  const prev = Object.getOwnPropertyDescriptor(globalThis, '__DSH_TRANSPORT__')
  let subplugins = [...initialSubplugins]
  let sseController: ReadableStreamDefaultController<Uint8Array> | undefined
  let sseOpens = 0
  let sseCloses = 0
  const encoder = new TextEncoder()

  Object.defineProperty(globalThis, '__DSH_TRANSPORT__', {
    configurable: true,
    writable: true,
    value: {
      async fetch(url: string, init?: RequestInit) {
        if (url === SUBPLUGINS_PATH) {
          return new Response(JSON.stringify({ subplugins }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        }
        if (url === JOBS_PATH) {
          sseOpens += 1
          const stream = new ReadableStream<Uint8Array>({
            start(controller) {
              sseController = controller
              init?.signal?.addEventListener('abort', () => {
                sseCloses += 1
                try { controller.close() } catch { /* Already closed. */ }
              }, { once: true })
            },
          })
          return new Response(stream, {
            status: 200,
            headers: { 'content-type': 'text/event-stream' },
          })
        }
        return new Response('not found', { status: 404 })
      },
    },
  })
  t.after(() => {
    if (prev) Object.defineProperty(globalThis, '__DSH_TRANSPORT__', prev)
    else Reflect.deleteProperty(globalThis, '__DSH_TRANSPORT__')
  })

  return {
    setSubplugins(next: string[]) { subplugins = [...next] },
    pushJobs(rows: unknown) {
      sseController!.enqueue(encoder.encode(`retry: 0\ndata: ${JSON.stringify(rows)}\n\n`))
    },
    disconnectJobs() { sseController!.close() },
    failJobs() { sseController!.error(new Error('offline')) },
    get sseOpens() { return sseOpens },
    get sseCloses() { return sseCloses },
  }
}

async function mountJobSurfaces(t: TestContext) {
  const dom = installDomEnvironment({ fromUrl: import.meta.url })
  const roots = bundle.createRootManager()
  const transport = setupTransport(t, ['background-jobs', 'approval', 'question'])
  const pending = createObservableSource(new Map())
  const sessions = createObservableSource({ byId: {} })
  const workspaces = createObservableSource({ items: [], archivedSessionIds: [] })
  const ctx = createTestContext({
    activeLocale: 'zh',
    services: {
      sessions: { list: sessions, binding: () => undefined },
      workspaces: { list: workspaces },
      uiSession: { pendingInteractions: pending },
      uiWorkspace: { openSession() {} },
    },
  })
  t.after(async () => {
    await roots.unmountAllAsync()
    await ctx.dispose()
    dom.restore()
    ctx.assertClean([pending, sessions, workspaces])
  })
  plugin.apply(ctx as unknown as Parameters<Client['apply']>[0])
  await flushMicrotasks()
  const { locale } = ctx
  await roots.mountSlotAsync(ctx.slots.require('sidebar.footer.action'), { locale, ownerProps: { wide: true } })
  await roots.mountSlotAsync(ctx.slots.require('shell.overlay'), { locale })
  await roots.act(async () => getOverlayManager().open('dsh-activity-hub'))
  const find = (selector: string) => dom.document.querySelector<HTMLElement>(selector)
  const checkStatus = (message: string) => {
    for (const surface of ['section.dah', '.dah-dialog']) {
      assert.equal(find(`${surface} .dah-statuses`)?.textContent, message)
    }
    assert.ok(!find('.dah-empty, .dah-dialog-empty'))
  }
  const push = (rows: unknown) => roots.act(async () => transport.pushJobs(rows))
  return { window: dom.window, act: roots.act, pending, transport, find, checkStatus, push }
}

test('the sidebar and dialog wait for a valid jobs snapshot before reporting no activity', async t => {
  const { checkStatus, find, push } = await mountJobSurfaces(t)
  checkStatus('正在获取后台任务…')
  assert.equal(find('.dah-dialog-count')?.textContent, '')
  await push({ malformed: true })
  checkStatus('暂时无法读取后台任务')
  await push([])
  assert.ok(!find('.dah-status-text'))
  assert.equal(find('.dah-empty')?.textContent, '暂无动态')
  assert.equal(find('.dah-dialog-empty')?.textContent, '暂无动态')
  assert.equal(find('.dah-dialog-count')?.textContent, '0 项')
})

test('empty labels stay hidden while the final jobs notice is fading out', async t => {
  const { act, find, push, window } = await mountJobSurfaces(t)
  window.Element.prototype.animate = () => { throw new Error('unexpected reorder') }
  await push([])
  for (const selector of ['.dah-empty', '.dah-dialog-empty']) {
    const label = find(selector)!
    const exiting = label.closest('.dah')!.querySelector('.dah-status-item[data-motion="exit"]')
    assert.ok(exiting)
    assert.equal(window.getComputedStyle(label).display, 'none')
    const event = new window.Event('transitionend', { bubbles: true })
    Object.defineProperty(event, 'propertyName', { value: 'grid-template-rows' })
    await act(async () => { exiting.dispatchEvent(event) })
    assert.notEqual(window.getComputedStyle(label).display, 'none')
  }
})

test('a clean jobs disconnect invalidates stale rows until the reconnect delivers a snapshot', async t => {
  const { act, transport, checkStatus, push, find } = await mountJobSurfaces(t)
  const job = { id: 'j', label: 'Build', startedAt: 1, status: 'running' }
  await push([job])
  assert.equal(find('.dah-dialog .dah-row-title')?.textContent, job.label)
  await act(async () => transport.disconnectJobs())
  checkStatus('暂时无法读取后台任务')
  assert.ok(!find('.dah-row'))
  assert.equal(transport.sseOpens, 2)
  await push([job])
  assert.ok(!find('.dah-status-text'))
  assert.equal(find('section.dah .dah-row-title')?.textContent, job.label)
  assert.equal(find('.dah-dialog .dah-row-title')?.textContent, job.label)
})

test('a jobs error leaves approvals and questions actionable on both surfaces', async t => {
  const { act, transport, checkStatus, push, find, pending, window } = await mountJobSurfaces(t)
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
  window.HTMLDialogElement.prototype.close = function () { this.open = false }
  window.HTMLElement.prototype.getClientRects = () => [new window.DOMRect()] as unknown as DOMRectList
  await push([])
  await act(async () => transport.failJobs())
  checkStatus('暂时无法读取后台任务')
  const approval = approvalFixture().request('a')
  const question = {
    ...createObservableSource({ channel: 'waterfall', closed: false, state: 'open' }),
    sessionId: 'q', key: 'q1', kind: 'question', questions: [{ id: 'one', question: '选择哪些？' }],
    engage() {}, holdFocus() {}, releaseFocus() {}, answer() {}, dismiss() {},
  }
  await act(async () => pending.publish(new Map<string, unknown>([['a', approval], ['q', question]])))
  checkStatus('暂时无法读取后台任务')
  assert.equal(find('.dah-count')?.textContent, '2')
  assert.equal(find('.dah-dialog-count')?.textContent, '2 项')
  const open = async (surface: string, kind: string) => {
    const button = find(`${surface} [data-hub-source="dsh-activity-hub.${kind}"] button`)
    assert.ok(button)
    await act(async () => button.click())
    assert.equal(button.getAttribute('aria-expanded'), 'true')
  }
  await open('.dah-dialog', 'approval')
  assert.ok(find('dialog button[data-choice="allowed-once"]:enabled'))
  await act(async () => { find('dialog')!.dispatchEvent(new window.Event('cancel', { cancelable: true })) })
  await act(async () => getOverlayManager().close())
  await open('section.dah', 'question')
  assert.ok(find('dialog textarea:enabled'))
})

test('live subplugin hot-toggle mounts and unmounts collectors, locales, and composer slots', async t => {
  const transport = setupTransport(t, [])
  const remoteListeners = new Map<string, Set<() => void>>()
  const sessions = createObservableSource({ byId: { a: { displayTitle: 'Alpha' } } })
  const workspaces = createObservableSource({ items: [{ title: 'WS', sessionIds: ['a'] }], archivedSessionIds: [] as string[] })
  const pending = createObservableSource(new Map())
  const opened: string[] = []
  const ctx = createTestContext({
    activeLocale: 'zh',
    services: {
      sessions: { list: sessions },
      workspaces: { list: workspaces },
      uiSession: { pendingInteractions: pending },
      uiWorkspace: { openSession: (id: string) => opened.push(id) },
      remote: {
        $on(event: string, listener: () => void) {
          let set = remoteListeners.get(event)
          if (!set) { set = new Set(); remoteListeners.set(event, set) }
          set.add(listener)
          return () => { set!.delete(listener) }
        },
      },
    },
  })
  t.after(async () => {
    await ctx.dispose()
    ctx.assertClean([sessions, workspaces, pending])
  })

  plugin.apply(ctx as unknown as Parameters<Client['apply']>[0])
  await flushMicrotasks()

  assert.equal(ctx.slots.entries('conversation.composer').length, 0)
  assert.equal(ctx.locale.getNamespace('dsh-activity-hub.jobs'), undefined)
  assert.equal(ctx.locale.getNamespace('dsh-activity-hub.approval'), undefined)
  assert.equal(ctx.locale.getNamespace('dsh-activity-hub.question'), undefined)

  // Hot-enable all three built-in sub-plugins via plugin-manager/changed.
  transport.setSubplugins(['background-jobs', 'approval', 'question'])
  for (const fn of remoteListeners.get('plugin-manager/changed') ?? []) fn()
  await flushMicrotasks()

  assertEightLocaleParity(ctx.locale.getNamespace('dsh-activity-hub.jobs'))
  assertEightLocaleParity(ctx.locale.getNamespace('dsh-activity-hub.approval'))
  assertEightLocaleParity(ctx.locale.getNamespace('dsh-activity-hub.question'))
  const composerEntries = ctx.slots.entries('conversation.composer')
  assert.deepEqual(composerEntries.map(e => e.options.priority).sort((a, b) => Number(a) - Number(b)), [-1, 0])

  const hub = ctx.get(plugin.ACTIVITY_HUB_SERVICE)!
  assert.equal(transport.sseOpens, 0)

  // Pending approval appears immediately on the hub feed.
  const req = {
    kind: 'approval', key: 'k1', sessionId: 'a', callId: 'c1', toolName: 'bash', answerable: true,
    async answer() {},
  }
  pending.publish(new Map([['a', req]]))
  assert.deepEqual(hub.feed!.getSnapshot().rows.map(r => r.sourceId), ['dsh-activity-hub.approval'])

  // Disable approval & question live: composer entries disappear and feed clears without restarting.
  transport.setSubplugins(['background-jobs'])
  ctx.emit('connection/reset')
  await flushMicrotasks()

  assert.equal(ctx.slots.entries('conversation.composer').length, 0)
  assert.equal(hub.feed!.getSnapshot().rows.length, 0)
  assert.equal(ctx.locale.getNamespace('dsh-activity-hub.approval'), undefined)
  assert.equal(ctx.locale.getNamespace('dsh-activity-hub.question'), undefined)
  assert.ok(ctx.locale.getNamespace('dsh-activity-hub.jobs'))

  // Disable background-jobs too.
  transport.setSubplugins([])
  for (const fn of remoteListeners.get('plugin-manager/changed') ?? []) fn()
  await flushMicrotasks()
  assert.equal(ctx.locale.getNamespace('dsh-activity-hub.jobs'), undefined)
})

test('built-in subplugins suspend legacy standalone collectors atomically and restore them when disabled', async t => {
  const transport = setupTransport(t, [])
  const sessions = createObservableSource({ byId: { a: { displayTitle: 'Alpha' } } })
  const workspaces = createObservableSource({ items: [{ title: 'WS', sessionIds: ['a'] }], archivedSessionIds: [] as string[] })
  const pending = createObservableSource(new Map())
  const ctx = createTestContext({
    activeLocale: 'zh',
    services: {
      sessions: { list: sessions },
      workspaces: { list: workspaces },
      uiSession: { pendingInteractions: pending },
      uiWorkspace: { openSession() {} },
    },
  })
  t.after(async () => {
    await ctx.dispose()
    ctx.assertClean([sessions, workspaces, pending])
  })

  plugin.apply(ctx as unknown as Parameters<Client['apply']>[0])
  await flushMicrotasks()
  const hub = ctx.get(plugin.ACTIVITY_HUB_SERVICE)!

  const legacyApprovalItems = createObservableSource([{ id: '1', title: 'Legacy A', kindLabel: '审批', urgency: 'attention' as const, timestamp: 1 }])
  const legacyApprovalMixedItems = createObservableSource([{ id: '2', title: 'Legacy Mixed', kindLabel: '审批', urgency: 'attention' as const, timestamp: 2 }])
  const legacyQuestionItems = createObservableSource([{ id: '3', title: 'Legacy Q', kindLabel: '待回答', urgency: 'attention' as const, timestamp: 3 }])
  const legacyJobsItems = createObservableSource([{ id: '4', title: 'Legacy Job', kindLabel: '后台', urgency: 'active' as const, timestamp: 4 }])

  hub.registerSource({ id: 'dsh-approval-inbox.approval', items: legacyApprovalItems })
  hub.registerSource({ id: 'dsh-approval-inbox', items: legacyApprovalMixedItems })
  hub.registerSource({ id: 'dsh-question-inbox', items: legacyQuestionItems })
  hub.registerSource({ id: 'dsh-background-jobs-sidebar', items: legacyJobsItems })

  assert.deepEqual(
    hub.feed!.getSnapshot().rows.map(r => r.sourceId).sort(),
    ['dsh-approval-inbox', 'dsh-approval-inbox.approval', 'dsh-background-jobs-sidebar', 'dsh-question-inbox'],
  )
  const revBefore = hub.feed!.getSnapshot().attentionRevision

  // Enable built-in approval, question, and background-jobs: legacy sources must all suspend with zero listeners.
  transport.setSubplugins(['approval', 'question', 'background-jobs'])
  ctx.emit('connection/reset')
  await flushMicrotasks()

  assert.deepEqual(
    [legacyApprovalItems, legacyApprovalMixedItems, legacyQuestionItems, legacyJobsItems].map(s => s.listenerCount),
    [0, 0, 0, 0],
  )
  assert.equal(hub.feed!.getSnapshot().rows.length, 0)
  // Built-in question source is also registered; legacy dsh-approval-inbox is suppressed by built-in approval.
  assert.equal(hub.feed!.getSnapshot().attentionRevision, revBefore)

  // Disable built-in approval & question: legacy sources resume automatically.
  transport.setSubplugins([])
  ctx.emit('connection/reset')
  await flushMicrotasks()

  assert.deepEqual(
    [legacyApprovalItems, legacyApprovalMixedItems, legacyQuestionItems, legacyJobsItems].map(s => s.listenerCount),
    [1, 1, 1, 1],
  )
})

test('createInbox guards identity, receipt expiry deferral, and raw argument extraction', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 42 })
  const f = approvalFixture()
  const p = f.request('a')
  f.publish(p)
  const inbox = createInbox(f.source as unknown as Parameters<typeof createInbox>[0])
  const release = inbox.hold(p as unknown as Parameters<typeof inbox.hold>[0])
  const submitted = inbox.answer(p as unknown as Parameters<typeof inbox.answer>[0], 'allowed-once')
  assert.equal(await inbox.answer(p as unknown as Parameters<typeof inbox.answer>[0], 'allowed-once'), false)
  assert.equal(await submitted, true)
  inbox.receipt(p as unknown as Parameters<typeof inbox.receipt>[0], 'allowed-once')
  release()
  assert.equal(inbox.getSnapshot()[0].receipt, 'allowed-once')

  const other = f.request('b')
  f.publish(other)
  const close = inbox.hold(other as unknown as Parameters<typeof inbox.hold>[0])
  t.mock.timers.tick(1301)
  assert.equal(inbox.getSnapshot().length, 2)
  close()
  assert.equal(inbox.getSnapshot()[0].request, other)
  assert.deepEqual(f.answers, [[p, 'allowed-once']])
  inbox.dispose()

  const req = f.request()
  const args = JSON.stringify({ command: 'printf hello' })
  const history = { entries: [{ event: { type: 'tool/call', data: { name: 'bash', callId: 'call', arguments: args } } }] }
  assert.equal(callArguments(req as never, history as never), args)
  assert.equal(callArguments({ ...req, callId: 'other' } as never, history as never), undefined)
  assert.equal(callArguments({ ...req, toolName: 'other' } as never, history as never), undefined)
  assert.equal(operation(req as never, args), 'printf hello')
  assert.equal(operation({ ...req, toolName: 'terminal_send' } as never, '{"text":"hello"}'), 'hello')
  assert.equal(operation(req as never, '{bad json'), '{bad json')
  assert.equal(operation(req as never), undefined)
})
