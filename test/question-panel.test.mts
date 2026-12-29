import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { after, test, type TestContext } from 'node:test'
import { createElement as h } from 'react'
import { createPortal } from 'react-dom'
import {
  createObservableSource,
  createTestContext,
  installDomEnvironment,
  loadClientBundle,
} from '@miorin/dsh-plugin-test-kit'
import { QUESTION_LABELS } from '../src/client/collectors/question/locale.ts'
import { SUBPLUGINS_PATH } from '../src/lib/subplugins.ts'

const dom = installDomEnvironment({ fromUrl: import.meta.url })
after(() => dom.restore())
const { window, document } = dom
window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
window.HTMLDialogElement.prototype.close = function () { this.open = false }
window.HTMLElement.prototype.getClientRects = () => [{}]
Object.defineProperties(document.documentElement, { clientWidth: { value: 800 }, clientHeight: { value: 600 } })
const Portal = ({ children }: { children: unknown }) => createPortal(children as never, document.body)
const require = createRequire(import.meta.url)
// Record handler props on the isolated JSX runtime. jsdom deliberately never emits trusted clicks.
const jsx = require('react/jsx-runtime')
const handlers = new Map<string, (ev: unknown) => void>()
const runtime = {
  ...jsx,
  jsx(type: unknown, props: Record<string, unknown>, key: unknown) {
    if (type === 'button' && props.onClick && typeof props.children === 'string') handlers.set(props.children, props.onClick as (ev: unknown) => void)
    return jsx.jsx(type, props, key)
  },
}
const bundle = loadClientBundle<typeof import('../src/client/index.js')>(new URL('../client.js', import.meta.url), {
  expectedId: '@miorin/dsh-activity-hub',
  jsxRuntime: runtime,
  primitiveOverrides: { MarkdownText: ({ text }: { text: string }) => h('p', {}, text) },
})
const { plugin } = bundle
const roots = bundle.createRootManager()
const act = roots.act
const activate = (text: string) => act(async () => handlers.get(text)!({ isTrusted: true, detail: 1 }))

const element = (selector: string) => document.querySelector(selector) as HTMLElement
const click = (selector: string) => act(async () => element(selector).click())
function type(value: string) {
  const field = element('dialog textarea') as HTMLTextAreaElement
  field.focus()
  Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')!.set!.call(field, value)
  field.dispatchEvent(new window.Event('input', { bubbles: true }))
}
function key(keyName: string, props = {}) {
  const event = new window.KeyboardEvent('keydown', { key: keyName, bubbles: true, cancelable: true, ...props })
  document.activeElement!.dispatchEvent(event)
  return event.defaultPrevented
}

async function flushMicrotasks(turns = 6) {
  for (let i = 0; i < turns; i += 1) await Promise.resolve()
}

async function mount(t: TestContext) {
  handlers.clear()
  document.body.innerHTML = '<button id="row"></button><textarea id="message">未发的消息</textarea>'
  const prevTransport = Object.getOwnPropertyDescriptor(globalThis, '__DSH_TRANSPORT__')
  Object.defineProperty(globalThis, '__DSH_TRANSPORT__', {
    configurable: true,
    writable: true,
    value: {
      async fetch(url: string) {
        if (url === SUBPLUGINS_PATH) {
          return new Response(JSON.stringify({ subplugins: ['question'] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        }
        return new Response('not found', { status: 404 })
      },
    },
  })
  const actions: unknown[] = []
  const p = {
    ...createObservableSource({ channel: 'waterfall', closed: false, state: 'open' }),
    sessionId: 's', key: 'same', kind: 'question',
    questions: [{
      id: 'one', question: '选择哪些？', detail: '详情', multiSelect: true,
      options: [{ label: 'A（推荐）' }, { label: 'B', description: '第二项' }],
    }],
    engage() { actions.push('edit') },
    holdFocus() { actions.push('hold') },
    releaseFocus() { actions.push('release') },
    answer(batch: unknown) { actions.push(batch) },
    dismiss() { actions.push('dismiss') },
  }
  const pending = createObservableSource(new Map([['s', p]]))
  const sessions = createObservableSource({ byId: { s: { displayTitle: '来源' } } })
  const ctx = createTestContext({
    activeLocale: 'zh',
    services: {
      sessions: { list: sessions },
      uiSession: { pendingInteractions: pending },
      uiWorkspace: { openSession: (id: string) => actions.push(id) },
    },
  })
  dom.localStorage.setItem(plugin.PREF_KEYS.hideWhenEmpty, 'false')
  plugin.apply(ctx as unknown as Parameters<typeof plugin.apply>[0])
  await flushMicrotasks()

  const hub = ctx.get(plugin.ACTIVITY_HUB_SERVICE)!
  const Footer = ctx.slots.require('sidebar.footer.action').component
  const Notice = ctx.slots.require('conversation.composer').component
  const view = (matched = p) => h(
    'section',
    {},
    h(Notice, { matched, useDocumentPortal: () => Portal }),
    h(Footer, { wide: true, t: (k: string) => k }),
  )
  const message = element('#message') as HTMLTextAreaElement
  message.focus()
  message.setSelectionRange(1, 3)
  const mounted = await roots.mountAsync(view())
  const render = (matched = p) => mounted.rerender(view(matched))
  t.after(async () => {
    await roots.unmountAllAsync()
    await ctx.dispose()
    dom.localStorage.clear()
    if (prevTransport) Object.defineProperty(globalThis, '__DSH_TRANSPORT__', prevTransport)
    else Reflect.deleteProperty(globalThis, '__DSH_TRANSPORT__')
    ctx.assertClean([pending, sessions])
  })
  const openRow = () => act(async () => {
    const rowBtn = element('[data-hub-source="dsh-activity-hub.question"] button.dah-row') as HTMLButtonElement
    rowBtn.click()
  })
  const getItems = () => hub.feed!.getSnapshot().rows.map(r => r.item)
  return { actions, getItems, p, message, pending, render, openRow }
}

test('arrival preserves chat selection, labels work, Escape and outside clicks retain the same draft across entry points', async t => {
  const f = await mount(t)
  assert.ok(document.activeElement === f.message)
  assert.equal((element('.diu-notice button') as HTMLButtonElement).style.color, 'var(--dsw-alias-brand-primary)')
  assert.equal(element('.diu-notice .diu-tag').textContent, '待回答')
  assert.equal(f.getItems()[0].kindLabel, element('.diu-notice .diu-tag').textContent)
  assert.deepEqual(f.actions, [])
  await f.openRow()
  assert.equal(document.activeElement!.tagName, 'H2')
  assert.equal(element('dialog').hasAttribute('data-drawer'), false)
  assert.equal(element('dialog p').textContent, '详情')
  assert.equal((element('input') as HTMLInputElement).checked, true)
  await click('label small')
  assert.equal((element('label:last-child input') as HTMLInputElement).checked, true)
  await act(async () => type('自填\n内容'))
  assert.equal(key('Enter'), false)
  assert.equal(key('Escape', { isComposing: true }), false)
  assert.ok(element('dialog'))
  await act(async () => { element('dialog').dispatchEvent(new window.CompositionEvent('compositionend', { bubbles: true })) })
  assert.equal(key('Escape'), true)
  assert.ok(element('dialog'))
  await new Promise(resolve => setTimeout(resolve, 90))
  await act(async () => { assert.equal(key('Escape'), true) })
  assert.ok(!element('dialog'))
  assert.match(f.getItems()[0].meta ?? '', /有草稿/)
  assert.ok(document.activeElement!.closest('[data-hub-source="dsh-activity-hub.question"]'))
  await click('.diu-notice button')
  assert.ok(element('dialog').parentElement === document.body)
  assert.equal(element('dialog').dataset.drawer, 'brand')
  assert.equal((element('dialog textarea') as HTMLTextAreaElement).value, '自填\n内容')
  assert.equal((element('label:last-child input') as HTMLInputElement).checked, true)
  await click('[data-primary]') // synthetic clicks never submit
  await click('dialog')
  assert.ok(!element('dialog'))
  assert.deepEqual(f.actions, ['hold', 'edit', 'release', 'hold', 'release'])
  assert.deepEqual([f.message.value, f.message.selectionStart, f.message.selectionEnd], ['未发的消息', 1, 3])
})

test('source navigation closes without sending, replacement expires the open dialog and starts fresh', async t => {
  const f = await mount(t)
  await f.openRow()
  await act(async () => type('旧草稿'))
  await click('.diu-source button')
  assert.ok(!element('dialog'))
  assert.deepEqual(f.actions, ['hold', 'edit', 'release', 's'])
  await f.openRow()
  assert.equal((element('dialog textarea') as HTMLTextAreaElement).value, '旧草稿')
  const next = { ...f.p, ...createObservableSource(f.p.getSnapshot()) }
  await act(async () => { f.pending.set(new Map([['s', next]])); f.render(next) })
  assert.equal(element('dialog').dataset.phase, 'expired')
  assert.ok(!element('[data-primary]'))
  await click('dialog header button')
  await f.openRow()
  assert.equal((element('dialog textarea') as HTMLTextAreaElement).value, '')
  assert.ok(!f.actions.includes('dismiss'))
})

test('submission survives collapse without blocking the app, locking the batch until the carrier responds', async t => {
  const f = await mount(t)
  const sent: unknown[] = []
  const response = Promise.withResolvers<void>()
  f.p.answer = (batch: unknown) => { sent.push(batch); return response.promise }
  await f.openRow()
  await activate('提交回答')
  assert.equal(element('dialog').dataset.phase, 'submitting')
  assert.equal((element('[data-primary]') as HTMLButtonElement).disabled, true)
  await click('dialog header button')
  assert.ok(!element('dialog'))
  await click('.diu-notice button')
  assert.equal(element('dialog').dataset.phase, 'submitting')
  assert.equal((element('[data-primary]') as HTMLButtonElement).disabled, true)
  await act(async () => response.resolve())
  assert.ok(!element('dialog'))
  assert.equal(element('.diu-notice [role=status]').textContent, '已发送')
  assert.equal(f.getItems().length, 0)
  assert.deepEqual(sent, [{ answers: [{ id: 'one', selected: ['A'] }] }])
  await act(async () => f.p.set({ channel: 'rpc', state: 'continued', closed: false }))
  await f.openRow()
  assert.equal(element('[role=alert]').textContent, 'error.resubmit')
  assert.equal(sent.length, 1)
})

test('navigation is local, last skip sends the complete batch and a failed attempt keeps the answers editable', async t => {
  const f = await mount(t)
  const sent: unknown[] = []
  const next = {
    ...f.p,
    questions: [...f.p.questions, { id: 'free', question: '补充说明' }],
    answer(batch: unknown) { sent.push(batch); if (sent.length === 1) throw new Error('transport') },
  }
  await act(async () => { f.pending.set(new Map([['s', next]])); f.render(next) })
  await f.openRow()
  await activate('action.next')
  assert.equal(element('h3').textContent, '补充说明')
  assert.equal(document.activeElement!.className, 'diu-body')
  assert.ok(!element('[role=radiogroup]'))
  await act(async () => type('保留'))
  await click('.diu-actions button')
  assert.equal(element('h3').textContent, '选择哪些？')
  await activate('action.skip')
  assert.equal((element('dialog textarea') as HTMLTextAreaElement).value, '保留')
  assert.deepEqual(sent, [])
  await activate('跳过并提交')
  assert.equal(element('[role=alert]').textContent, QUESTION_LABELS.zh.failed)
  assert.equal((element('dialog textarea') as HTMLTextAreaElement).value, '保留')
  await activate('提交回答')
  assert.ok(!element('dialog'))
  assert.deepEqual(sent, [
    { answers: [{ id: 'one', selected: [] }, { id: 'free', selected: [] }] },
    { answers: [{ id: 'one', selected: [] }, { id: 'free', selected: [], custom: '保留' }] },
  ])
})

test('a cancellable request requires fresh confirmation after reopening, timer controls do not answer', async t => {
  const f = await mount(t)
  ;(f.p as Record<string, unknown>).dismissal = 'cancel'
  ;(f.p as Record<string, unknown>).takeTime = () => f.actions.push('wait')
  await act(async () => f.p.set({ ...f.p.getSnapshot(), waitState: 'counting', countdown: { running: true, remainingMs: 2000 } } as never))
  await f.openRow()
  await click('footer button')
  await activate('放弃整组问题')
  assert.equal(element('.dqi-cancel').textContent, '确认放弃')
  await click('dialog header button')
  await f.openRow()
  assert.equal(element('.dqi-cancel').textContent, '放弃整组问题')
  assert.deepEqual(f.actions, ['hold', 'wait', 'release', 'hold'])
  await activate('放弃整组问题')
  await activate('确认放弃')
  assert.equal(f.actions.filter(a => a === 'dismiss').length, 1)
  assert.ok(!element('dialog'))
})
