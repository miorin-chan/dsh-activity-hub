import { createElement } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { createActivityHub } from './hub.js'
import { LABELS, NS } from './locale.js'
import { createPreferencesStore } from './preferences.js'
import { ACTIVITY_HUB_SERVICE } from './protocol.js'
import { registerSettings } from './settings.js'
import { ActivityFooter, ActivityShortcut } from './view.js'

export const inject = ['locale', 'slots', 'layout']

const FOOTER_SLOT = 'sidebar.footer.action'
const SHORTCUT_SLOTS = ['shell.overlay', 'conversation.session.header.utilities'] as const

export function apply(ctx: Context): void {
  ctx.effect(() => ctx.locale.register(NS, LABELS), `${NS}: locale`)

  const prefs = createPreferencesStore()
  ctx.effect(() => () => prefs.dispose(), `${NS}: preferences`)

  const hub = createActivityHub()
  ctx.effect(() => {
    const unprovide = ctx.provide(ACTIVITY_HUB_SERVICE, hub.api)
    return () => {
      unprovide()
      hub.dispose()
    }
  }, `${NS}: service`)

  registerSettings(ctx, prefs)

  let pageExpanded = prefs.getSnapshot().defaultExpanded
  const onExpandedChange = (next: boolean): void => {
    pageExpanded = next
  }

  ctx.effect(() => ctx.slots.inject(FOOTER_SLOT, () => ctx.slots.register({
    name: FOOTER_SLOT,
    id: NS,
    order: 90,
    locale: NS,
  }, ({ wide, t }) => createElement(ActivityFooter, {
    hub,
    prefs,
    wide,
    t,
    initialExpanded: pageExpanded,
    onExpandedChange,
  }))), `${NS}: footer`)

  for (const name of SHORTCUT_SLOTS) {
    ctx.effect(() => ctx.slots.inject(name, () => ctx.slots.register({
      name,
      id: NS,
      order: 90,
      locale: NS,
    }, ({ t, usePanelInfo }) => createElement(ActivityShortcut, {
      ctx,
      hub,
      t,
      overlay: name === 'shell.overlay',
      usePanelInfo,
    }))), `${NS}: ${name}`)
  }
}

export { createActivityHub, footerState } from './hub.js'
export { createPreferencesStore, PREF_KEYS } from './preferences.js'
export * from './protocol.js'
