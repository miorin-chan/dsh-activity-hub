import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test, type TestContext } from 'node:test'
import { JSDOM } from 'jsdom'
import { act, createElement as h, Fragment, useState } from 'react'
import type { ActivityActivateContext, ActivityItem, SidebarActivityHubV1 } from '../src/client/protocol.js'
import { reconcileEntries, survivingOrderChanged } from '../src/client/motion-state.ts'
import { getOverlayManager } from '@miorin/dsh-global-overlay'

const require = createRequire(import.meta.url)
const { window } = new JSDOM('<body/>', { url: 'https://example.invalid/' })
const { document } = window
Object.assign(globalThis, { window, document, IS_REACT_ACT_ENVIRONMENT: true })
const { createRoot } = await import('react-dom/client')
let client: typeof import('../src/client/index.js')
window.__ModuleLoader__ = { load({ factory }) {
  client = factory((id: string) => id === '@deepseek-ai/dsh-client-ui-primitives'
    ? {
      IconLayersOutlineMedium: () => null,
      IconTriangleRightFillRegular: () => null,
      Tooltip: ({ children }) => children,
      // The host Modal reduced to its contract: a card with a close control, the body, and the footer.
      Modal: ({ open, onClose, title, closeLabel, className, contentClassName, children, footer }) => open
        ? h('div', { className, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
            h('button', { type: 'button', 'aria-label': closeLabel, onClick: onClose }),
            h('div', { className: contentClassName }, children),
            footer)
        : null,
    }
    : require(id))
} }
await import('../client.js')

function mount(t: TestContext) {
  const errors: Error[] = []
  const root = createRoot(document.body, { onCaughtError: error => errors.push(error) })
  const stops: (() => void)[] = []
  let service!: SidebarActivityHubV1
  let Footer
  let Dialog
  let HeaderPill
  let command: { resolve(context: { modal: string | null, region: string }): { status: string, run?: () => void } } | undefined
  window.localStorage.setItem(client.PREF_KEYS.hideWhenEmpty, 'true')
  client.apply({
    effect: install => stops.push(install()),
    inject(_deps, install) {
      install({
        effect: install => stops.push(install()),
        locale: { bind: () => (key: string) => key },
        shortcuts: { register(registered) { command = registered; return () => { command = undefined } } },
      })
    },
    provide(_, value) { service = value; return () => {} },
    locale: { register: () => () => {} },
    slots: {
      inject: (_, start) => start(),
      register({ name, id }, component) {
        if (name === 'sidebar.footer.action') Footer = component
        if (id === 'dsh-activity-hub-dialog') Dialog = component
        if (name === 'conversation.session.header.utilities') HeaderPill = component
        return () => {}
      },
    },
  } as Parameters<typeof client.apply>[0])
  t.after(async () => {
    await act(async () => root.unmount())
    for (const stop of stops.reverse()) stop()
    window.localStorage.clear()
  })
  const translate = (key: string) => key
  return {
    service, errors, HeaderPill, Dialog,
    /** Render the dialog alone, or beside the sidebar footer when `wide` is set. */
    render: (wide?: boolean) => act(async () => {
      root.render(h(Fragment, null, wide === undefined ? null : h(Footer, { wide, t: translate }), h(Dialog, { t: translate })))
    }),
    renderTree: (node: ReturnType<typeof h>) => act(async () => { root.render(node) }),
    toggle: () => act(async () => { command!.resolve({ modal: null, region: 'page' }).run!() }),
  }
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

test('the dialog mirrors the list, wakes lazy sources, and closes when a source leaves it', async t => {
  const { service, render, toggle } = mount(t)
  const items = feed<ActivityItem[]>([item])
  const activated: ActivityActivateContext[] = []
  const menus: ActivityActivateContext[] = []
  service.registerSource({ id: 'pages', items, subscribeWhen: 'surface-visible',
    onActivate: (_id, context) => { activated.push(context) },
    onContextMenu: (_id, context) => { menus.push(context) },
    renderOverlay: ({ closePopover }) => h('button', { type: 'button', 'aria-label': 'Leave', onClick: closePopover }, 'Leave'),
  })
  await render()
  assert.equal(find('.dah-dialog'), null)
  assert.equal(service.surface.getSnapshot().listVisible, false)

  await toggle()
  assert.equal(service.surface.getSnapshot().dialogOpen, true)
  assert.equal(service.surface.getSnapshot().listVisible, true)
  const dialog = find('.dah-dialog')
  assert.equal(dialog.querySelector('.dah-dialog-count').textContent, 'countOne')
  const row = dialog.querySelector('[data-hub-source="pages"] button.dah-row')
  await act(async () => { row.click() })
  assert.deepEqual(activated.map(context => context.surface), ['overlay'])
  assert.equal(activated[0].rowElement, row)
  // The source's overlay renders once, beside the card rather than inside it.
  const overlay = find('button[aria-label="Leave"]')
  assert.equal(document.querySelectorAll('button[aria-label="Leave"]').length, 1)
  assert.equal(overlay.closest('.dah-dialog'), null)

  // A context menu opens in place and keeps the dialog.
  const mouse = new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 })
  await act(async () => { assert.equal(row.dispatchEvent(mouse), false) })
  assert.equal(menus.length, 1)
  assert.notEqual(find('.dah-dialog'), null)

  // Leaving through the overlay closes the dialog and puts the lazy source back to sleep.
  await act(async () => { overlay.click() })
  assert.equal(find('.dah-dialog'), null)
  assert.equal(service.surface.getSnapshot().dialogOpen, false)
  assert.equal(service.surface.getSnapshot().listVisible, false)

  // The shortcut and the close control toggle and dismiss the same dialog.
  await toggle()
  assert.notEqual(find('.dah-dialog'), null)
  await act(async () => find('.dah-dialog button[aria-label="close"]').click())
  assert.equal(find('.dah-dialog'), null)
  await toggle()
  await toggle()
  assert.equal(find('.dah-dialog'), null)
})

test('another dialog replaces the activity dialog and the shortcut switches back', async t => {
  const { service, render, toggle } = mount(t)
  const items = feed<ActivityItem[]>([item])
  service.registerSource({ id: 'pages', items })
  const other = getOverlayManager().register('test-other-dialog')
  t.after(() => { other.dispose() })
  await render()
  await toggle()
  assert.notEqual(find('.dah-dialog'), null)
  await act(async () => { other.open() })
  assert.equal(find('.dah-dialog'), null)
  assert.equal(service.surface.getSnapshot().dialogOpen, false)
  await toggle()
  assert.notEqual(find('.dah-dialog'), null)
  assert.equal(service.surface.getSnapshot().dialogOpen, true)
  assert.equal(other.isOpen(), false)
})

test('only the surface that opened an overlay hosts it, and a closed dialog hands it back', async t => {
  const { service, render, toggle } = mount(t)
  const items = feed<ActivityItem[]>([item])
  service.registerSource({ id: 'pages', items, renderOverlay: () => h('div', { 'data-overlay': 'pages' }, 'Overlay') })
  await render(true)
  assert.equal(document.querySelectorAll('[data-overlay="pages"]').length, 1)
  await toggle()
  await act(async () => { find('.dah-dialog [data-hub-source="pages"] button.dah-row').click() })
  assert.equal(document.querySelectorAll('[data-overlay="pages"]').length, 1)
  assert.equal(find('[data-overlay="pages"]').closest('.dah-dialog'), null)
  // Closing the dialog returns the overlay to the sidebar footer.
  await act(async () => find('.dah-dialog button[aria-label="close"]').click())
  assert.equal(find('.dah-dialog'), null)
  assert.equal(document.querySelectorAll('[data-overlay="pages"]').length, 1)
  assert.equal(find('[data-overlay="pages"]').closest('.dah'), null)
})

test('a new attention item stays out of the collapsed sidebar while the dialog is open', async t => {
  const { service, render, toggle } = mount(t)
  const items = feed<ActivityItem[]>([item])
  service.registerSource({ id: 'pages', items })
  await render(true)
  await act(async () => find('.dah-heading').click())
  assert.equal(find('.dah-heading').getAttribute('aria-expanded'), 'false')
  await toggle()
  await items.update([item, { ...item, id: 'waiting', urgency: 'attention' }])
  assert.equal(find('.dah-heading').getAttribute('aria-expanded'), 'false')
  assert.ok(find('.dah-dialog [data-hub-source="pages"] button.dah-row'))
  await act(async () => find('.dah-dialog button[aria-label="close"]').click())
  await items.update([item, { ...item, id: 'next', urgency: 'attention' }])
  assert.equal(find('.dah-heading').getAttribute('aria-expanded'), 'true')
})

test('arrow keys walk the dialog rows without answering a pending request', async t => {
  const { service, render, toggle } = mount(t)
  const items = feed<ActivityItem[]>([item, { ...item, id: 'second', current: false }])
  const activated: string[] = []
  service.registerSource({ id: 'pages', items, onActivate: id => { activated.push(id) } })
  await render()
  await toggle()
  const body = find('.dah-dialog-body')
  const rows = [...body.querySelectorAll('button.dah-row')]
  const key = (key: string) => body.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key }))
  assert.equal(rows.length, 2)
  assert.equal(key('Enter'), true)
  assert.equal(key('ArrowDown'), false)
  assert.equal(document.activeElement, rows[0])
  key('ArrowDown')
  assert.equal(document.activeElement, rows[1])
  key('ArrowDown')
  assert.equal(document.activeElement, rows[1])
  key('ArrowUp')
  assert.equal(document.activeElement, rows[0])
  key('End')
  assert.equal(document.activeElement, rows[1])
  key('Home')
  assert.equal(document.activeElement, rows[0])
  assert.equal(key('ArrowLeft'), true)
  assert.deepEqual(activated, [])
  await act(async () => { rows[1].click() })
  assert.deepEqual(activated, ['second'])
})

test('right-header pill shows only while collapsed with content, opens the centered dialog, and falls back on blank Hero', async t => {
  const { service, HeaderPill, Dialog, renderTree } = mount(t)
  const items = feed<ActivityItem[]>([])
  service.registerSource({ id: 'pages', items })
  const translate = (key: string, params?: Record<string, unknown>) =>
    params ? `${key}:${String(params.n ?? '')}` : key

  const frame = (collapsed: boolean, mode: 'active' | 'blank' | 'global' | 'rightbar') => h(
    'div',
    { 'data-sidebar-collapsed': collapsed ? '' : undefined },
    mode === 'active' && h('div', { 'data-slot': 'conversation.session.header.utilities' }, h(HeaderPill, { t: translate })),
    mode === 'blank' && h('div', { 'data-conversation-header-corner': '' }, h('button', { type: 'button', id: 'corner-end' }, 'R')),
    mode === 'rightbar' && h('div', { 'data-rightbar-col': '' }, h('div', { 'data-slot': 'conversation.session.header.utilities' }, h(HeaderPill, { t: translate }))),
    h('div', { 'data-shell-overlay': '' }, h(Dialog, { t: translate })),
  )

  // Expanded sidebar or empty hub keeps header clean.
  await renderTree(frame(false, 'active'))
  assert.equal(find('[data-dsh-activity-hub-pill]'), null)
  await renderTree(frame(true, 'active'))
  assert.equal(find('[data-dsh-activity-hub-pill]'), null)

  // Non-empty hub while collapsed shows pill with count + tone and toggles ActivityDialog.
  await items.update([{ ...item, urgency: 'attention' }])
  const pill = find('[data-dsh-activity-hub-pill]') as HTMLButtonElement | null
  assert.ok(pill)
  assert.equal(pill.textContent, '1')
  assert.equal(pill.getAttribute('data-tone'), 'warn')
  assert.equal(pill.getAttribute('aria-expanded'), 'false')
  await act(async () => { pill.click() })
  assert.notEqual(find('.dah-dialog'), null)
  assert.equal(pill.getAttribute('aria-expanded'), 'true')
  await act(async () => { pill.click() })
  assert.equal(find('.dah-dialog'), null)

  // Embedded rightbar conversation never renders a duplicate pill.
  await renderTree(frame(true, 'rightbar'))
  assert.equal(find('[data-dsh-activity-hub-pill]'), null)

  // Blank Hero conversation portals the pill before corner controls; global panels omit it.
  await renderTree(frame(true, 'blank'))
  const corner = find('[data-conversation-header-corner]')!
  const blankAnchor = corner.querySelector('[data-dsh-activity-hub-blank]')
  assert.ok(blankAnchor)
  assert.equal(blankAnchor.nextElementSibling?.id, 'corner-end')
  await act(async () => { (blankAnchor.querySelector('[data-dsh-activity-hub-pill]') as HTMLButtonElement).click() })
  assert.notEqual(find('.dah-dialog'), null)
  await act(async () => { find('.dah-dialog button[aria-label="close"]').click() })

  await renderTree(frame(true, 'global'))
  assert.equal(find('[data-dsh-activity-hub-pill]'), null)
})

test('motion reconciliation anchors exiting items, resurrects returning keys, and detects reorders', () => {
  const key = (id: string) => id
  const initial = reconcileEntries([], ['a', 'b', 'c'], key, true)
  const exited = reconcileEntries(initial, ['a', 'c'], key, true)
  assert.deepEqual(exited.map(e => `${e.key}:${e.phase}`), ['a:live', 'b:exit', 'c:live'])
  const resurrected = reconcileEntries(exited, ['a', 'b', 'c'], key, true)
  assert.deepEqual(resurrected.map(e => `${e.key}:${e.phase}`), ['a:live', 'b:live', 'c:live'])
  assert.deepEqual(reconcileEntries(exited, ['a'], key, false).map(e => `${e.key}:${e.phase}`), ['a:live'])
  assert.equal(survivingOrderChanged(['a', 'b'], ['x', 'a', 'b']), false)
  assert.equal(survivingOrderChanged(['a', 'b'], ['b', 'a']), true)
})

test('departing rows and hidden sections stay inert during exit and settle immediately under reduced motion', async t => {
  const originalMatchMedia = window.matchMedia
  const originalAnimate = window.Element.prototype.animate
  const originalHidden = Object.getOwnPropertyDescriptor(document, 'hidden')
  let reduced = false
  const listeners = new Set<() => void>()
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
  window.matchMedia = (() => ({
    get matches() { return reduced },
    addEventListener: (_: string, fn: () => void) => { listeners.add(fn) },
    removeEventListener: (_: string, fn: () => void) => { listeners.delete(fn) },
  })) as unknown as typeof window.matchMedia
  window.Element.prototype.animate = (() => ({ cancel() {}, onfinish: null })) as unknown as typeof window.Element.prototype.animate
  t.after(() => {
    window.matchMedia = originalMatchMedia
    window.Element.prototype.animate = originalAnimate
    if (originalHidden) Object.defineProperty(document, 'hidden', originalHidden)
    else delete (document as unknown as Record<string, unknown>).hidden
  })

  const { service, render } = mount(t)
  const a: ActivityItem = { ...item, id: 'a', timestamp: 2 }
  const b: ActivityItem = { ...item, id: 'b', current: false, timestamp: 1 }
  const items = feed<ActivityItem[]>([a, b])
  const activated: string[] = []
  service.registerSource({ id: 'jobs', items, onActivate: id => activated.push(id) })
  await render(true)

  const finishGrid = (el: Element) => {
    const ev = new window.Event('transitionend', { bubbles: true })
    Object.defineProperty(ev, 'propertyName', { value: 'grid-template-rows' })
    return act(async () => { el.dispatchEvent(ev) })
  }

  // Departing row stays inert (non-button, stripped of live data-hub-source) until transitionend.
  await items.update([a])
  const exitingRow = find('.dah-list > li[data-motion="exit"]')
  assert.ok(exitingRow)
  assert.equal(exitingRow.hasAttribute('data-hub-source'), false)
  assert.equal(exitingRow.querySelector('button'), null)
  assert.equal(activated.length, 0)
  await finishGrid(exitingRow)
  assert.equal(find('.dah-list > li[data-motion="exit"]'), null)

  // Returning the same key mid-exit resurrects without duplicates.
  await items.update([a, b])
  await items.update([a])
  assert.equal(document.querySelectorAll('.dah-list > li').length, 2)
  await items.update([a, b])
  assert.equal(document.querySelectorAll('.dah-list > li').length, 2)
  assert.equal(find('.dah-list > li[data-motion="exit"]'), null)

  // Clearing the last item with hideWhenEmpty keeps the section exiting inert until transitionend.
  await items.update([])
  const exitingSection = find('section.dah[data-motion="exit"]')
  assert.ok(exitingSection)
  assert.equal(exitingSection.getAttribute('aria-hidden'), 'true')
  await finishGrid(exitingSection)
  assert.equal(find('section.dah'), null)

  // Reduced motion settles exits immediately with zero ghosts.
  await items.update([a])
  reduced = true
  for (const fn of listeners) await act(async () => fn())
  await items.update([])
  assert.equal(find('section.dah'), null)
})
