import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test, type TestContext } from 'node:test'
import { JSDOM } from 'jsdom'
import { act, createElement as h, useState } from 'react'
import type { ActivityActivateContext, ActivityItem, SidebarActivityHubV1 } from '../src/client/protocol.js'

const require = createRequire(import.meta.url)
const { window } = new JSDOM('<body/>', { url: 'https://example.invalid/' })
const { document } = window
Object.assign(globalThis, { window, document, IS_REACT_ACT_ENVIRONMENT: true })
const { createRoot } = await import('react-dom/client')
let client: typeof import('../src/client/index.js')
window.__ModuleLoader__ = { load({ factory }) {
  client = factory((id: string) => id === '@deepseek-ai/dsh-client-ui-primitives'
    ? { IconLayersOutlineMedium: () => null, IconTriangleRightFillRegular: () => null, Tooltip: ({ children }) => children }
    : require(id))
} }
await import('../client.js')

function mount(t: TestContext) {
  const errors: Error[] = []
  const root = createRoot(document.body, { onCaughtError: error => errors.push(error) })
  const stops: (() => void)[] = []
  let service!: SidebarActivityHubV1
  let Footer
  window.localStorage.setItem(client.PREF_KEYS.hideWhenEmpty, 'true')
  client.apply({
    effect: install => stops.push(install()),
    provide(_, value) { service = value; return () => {} },
    locale: { register: () => () => {} },
    slots: {
      inject: (_, start) => start(),
      register({ name }, component) {
        if (name === 'sidebar.footer.action') Footer = component
        return () => {}
      },
    },
  } as Parameters<typeof client.apply>[0])
  t.after(async () => {
    await act(async () => root.unmount())
    for (const stop of stops.reverse()) stop()
    window.localStorage.clear()
  })
  return { service, errors, render: (wide: boolean) => act(async () => {
    root.render(h(Footer, { wide, t: (key: string) => key }))
  }) }
}

function feed<T>(initial: T) {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => value,
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } },
    update: (next: T) => act(async () => {
      value = next
      for (const fn of listeners) fn()
    }),
  }
}

const item: ActivityItem = { id: 'page', title: 'Page', urgency: 'info', current: true, kindLabel: 'Type', timestamp: 1 }
const find = (selector: string) => document.querySelector(selector)

for (const wide of [true, false]) {
  const surface = wide ? 'sidebar' : 'popover'
  test(`${surface} delegates mouse and keyboard menus once and keeps activation separate`, async t => {
    const { service, render } = mount(t)
    const items = feed([item])
    const menus: ActivityActivateContext[] = []
    const activated: string[] = []
    service.registerSource({ id: 'pages', items,
      onActivate: id => activated.push(id),
      onContextMenu(id, ctx) { menus.push(ctx) },
    })
    service.registerSource({ id: 'other', items: feed([{ ...item, current: false }]) })
    await render(wide)
    assert.equal(find('.dah-count').textContent, '2')
    if (!wide) assert.equal(find('.dah-badge').textContent, '2')
    const row = find('[data-hub-source="pages"] button')
    assert.equal(row.getAttribute('aria-current'), 'page')
    assert.equal(row.hasAttribute('aria-expanded'), false)
    const mouse = () => new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 35, clientY: 46 })
    const key = (key: string, flags = {}) => new window.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key, ...flags })
    const other = find('[data-hub-source="other"] button')
    assert.equal(other.dispatchEvent(mouse()), true)
    assert.equal(other.dispatchEvent(key('ContextMenu')), true)
    assert.equal(row.dispatchEvent(mouse()), false)
    assert.equal(menus[0].rowElement, row)
    assert.equal(menus[0].surface, surface)
    assert.deepEqual([menus[0].event.clientX, menus[0].event.clientY], [35, 46])
    assert.equal(row.dispatchEvent(key('F10')), true)
    assert.equal(row.dispatchEvent(key('ContextMenu', { ctrlKey: true })), true)
    assert.equal(row.dispatchEvent(key('ContextMenu', { isComposing: true })), true)
    assert.equal(row.dispatchEvent(key('F10', { shiftKey: true })), false)
    row.dispatchEvent(key('F10', { shiftKey: true, repeat: true }))
    row.dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
    assert.equal(menus.length, 2)
    assert.equal(row.dispatchEvent(key('ContextMenu')), false)
    assert.equal(menus[2].event.clientX, 0)
    assert.equal(menus[2].event.clientY, 0)
    row.dispatchEvent(new window.Event('pointerdown', { bubbles: true }))
    row.dispatchEvent(mouse())
    assert.equal(menus.length, 4)
    assert.deepEqual(activated, [])
    row.click()
    assert.deepEqual(activated, ['page'])
    await items.update([{ ...item, current: false }])
    assert.equal(row.hasAttribute('aria-current'), false)
    await items.update([{ ...item, interactive: false }])
    assert.equal(find('[data-hub-source="pages"] button'), null)
    assert.equal(find('[data-hub-source="pages"] .dah-row').dispatchEvent(mouse()), true)
    assert.equal(menus.length, 4)
  })

  test(`${surface} preserves overlay focus and isolates a failed renderer with an empty list`, async t => {
    const { service, render, errors } = mount(t)
    const items = feed<ActivityItem[]>([])
    const keepMounted = feed(true)
    const actions: boolean[] = []
    let closed = 0
    service.registerSource({ id: 'broken', items, renderOverlay() { throw new Error('failed overlay') } })
    service.registerSource({ id: 'hidden', items, renderOverlay: () => null })
    const unregister = service.registerSource({ id: 'pages', items, keepMounted,
      renderOverlay({ wide, closePopover, focusHeading }) {
        const [label] = useState('Close review')
        return h('button', { type: 'button', 'aria-label': label, onClick() {
          actions.push(wide); closePopover(); focusHeading()
        } }, label)
      },
    })
    await render(wide)
    if (!wide) find('.dah-popover').hidePopover = () => { closed++ }
    assert.deepEqual(errors.map(error => error.message), ['failed overlay'])
    assert.equal(find('.dah-empty').textContent, 'empty')
    const selector = 'button[aria-label="Close review"]'
    assert.equal(document.querySelectorAll(selector).length, 1)
    assert.equal(find(selector).closest('.dah'), null)
    assert.equal(find('.dah-header .dah-count').textContent, '0')
    assert.equal(document.querySelectorAll('.dah-header button').length, wide ? 1 : 0)
    find(selector).click()
    assert.deepEqual(actions, [wide])
    assert.equal(closed, wide ? 0 : 1)
    assert.equal(document.activeElement, find(wide ? '.dah-heading' : '.dah-badge'))
    await items.update([item])
    assert.equal(find('.dah-empty'), null)
    assert.ok(find(selector))
    await act(async () => unregister())
    assert.equal(find(selector), null)
    await act(async () => {
      service.registerSource({ id: 'broken', items, renderOverlay: () => h('div', { role: 'dialog' }, 'Recovered') })
    })
    assert.equal(find('[role="dialog"]').textContent, 'Recovered')
    await items.update([])
    assert.equal(find('.dah'), null)
    assert.equal(find('[role="dialog"]').textContent, 'Recovered')
  })
}

test('info and active rows preserve manual collapse until a fresh attention request arrives', async t => {
  const { service, render } = mount(t)
  const items = feed([item])
  service.registerSource({ id: 'pages', items })
  await render(true)
  const heading = find('.dah-heading')
  await act(async () => heading.click())
  await items.update([item, { ...item, id: 'next', current: false }])
  assert.equal(heading.getAttribute('aria-expanded'), 'false')
  await items.update([{ ...item, urgency: 'active' }])
  assert.equal(heading.getAttribute('aria-expanded'), 'false')
  await items.update([{ ...item, urgency: 'attention' }])
  assert.equal(heading.getAttribute('aria-expanded'), 'true')
})
