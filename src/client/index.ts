import { createElement, Fragment } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-plugin-manager/types'
import { fetchBridge } from '@miorin/dsh-http-bridge/client'
import { OverlayOutlet, getOverlayManager } from '@miorin/dsh-global-overlay'
import {
  parseSubpluginsPayload,
  SUBPLUGIN_APPROVAL,
  SUBPLUGIN_JOBS,
  SUBPLUGIN_QUESTION,
  SUBPLUGINS_PATH,
} from '../lib/subplugins.js'
import { mountApproval } from './collectors/approval/index.js'
import { mountBackgroundJobs } from './collectors/jobs.js'
import { mountQuestion } from './collectors/question/index.js'
import { ActivityDialog } from './dialog.js'
import { createActivityHub } from './hub.js'
import { LABELS, NS } from './locale.js'
import { createPreferencesStore, type HubProfile } from './preferences.js'
import { ACTIVITY_HUB_SERVICE } from './protocol.js'
import { registerSettings } from './settings.js'
import { installDialogShortcut } from './shortcut.js'
import { ActivityBlankHeaderPill, ActivityFooter, ActivityHeaderPill, HEADER_ORDER } from './view.js'

declare module '@deepseek-ai/cordis' {
  interface Events {
    'connection/reset'(): void
  }
}

export const inject = ['locale', 'slots', 'configForms'] satisfies (keyof Context)[]
export type PluginContext = Pick<Context, (typeof inject)[number] | 'effect' | 'inject' | 'on' | 'provide'>

const FOOTER_SLOT = 'sidebar.footer.action'
const HEADER_UTILITIES_SLOT = 'conversation.session.header.utilities'
const DIALOG_SLOT = 'shell.overlay'

async function fetchActiveSubplugins(): Promise<readonly string[] | null> {
  try {
    const response = await fetchBridge(SUBPLUGINS_PATH, {
      method: 'GET',
      credentials: 'same-origin',
      headers: { accept: 'application/json' },
    })
    return response.ok ? parseSubpluginsPayload(await response.json()) : null
  } catch {
    return null
  }
}

export function apply(ctx: PluginContext): void {
  ctx.effect(() => ctx.locale.register(NS, LABELS), `${NS}: locale`)

  const prefs = createPreferencesStore(ctx.configForms.get<HubProfile>(NS))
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

  const dialog = getOverlayManager().register(NS)
  ctx.effect(() => () => { dialog.dispose() }, `${NS}: dialog`)
  ctx.effect(() => ctx.slots.inject(DIALOG_SLOT, () => ctx.slots.register({
    name: DIALOG_SLOT,
    id: `${NS}-dialog`,
    order: 90,
    locale: NS,
  }, ({ t }) => createElement(
    Fragment,
    null,
    createElement(ActivityBlankHeaderPill, { hub, dialog, t }),
    createElement(OverlayOutlet, {
      overlay: dialog,
      children: createElement(ActivityDialog, { hub, dialog, t }),
    }),
  ))), `${NS}: dialog`)

  // Optional: a shell without the shortcuts service keeps the sidebar hub and loses only the dialog.
  ctx.inject(['shortcuts'], (scope: PluginContext & Pick<Context, 'shortcuts'>) => {
    scope.effect(() => installDialogShortcut(scope, dialog), `${NS}: dialog shortcut`)
  })

  // Built-in collectors mirror the enabled Host sub-plugin rows live without restarting DSH.
  let syncSubplugins = (): void => {}
  ctx.effect(() => {
    let disposed = false
    let syncSeq = 0
    const mounted = new Map<string, () => void>()

    const mountSubplugin = (id: string): (() => void) | undefined => {
      switch (id) {
        case SUBPLUGIN_JOBS: return mountBackgroundJobs(ctx, hub.api)
        case SUBPLUGIN_APPROVAL: return mountApproval(ctx, hub.api)
        case SUBPLUGIN_QUESTION: return mountQuestion(ctx, hub.api)
        default: return undefined
      }
    }

    const sync = (): void => {
      const seq = ++syncSeq
      void fetchActiveSubplugins().then(subplugins => {
        if (disposed || seq !== syncSeq || subplugins === null) return
        const want = new Set(subplugins)
        for (const [id, unmount] of [...mounted]) {
          if (!want.has(id)) {
            mounted.delete(id)
            unmount()
          }
        }
        for (const id of want) {
          if (mounted.has(id)) continue
          const unmount = mountSubplugin(id)
          if (unmount) mounted.set(id, unmount)
        }
      })
    }
    syncSubplugins = sync

    sync()
    const offReset = ctx.on('connection/reset', sync)
    return () => {
      disposed = true
      syncSubplugins = () => {}
      offReset()
      for (const unmount of mounted.values()) unmount()
      mounted.clear()
    }
  }, `${NS}: subplugins`)

  // Subscribe to plugin manager updates only when the remote service is available.
  ctx.inject(['remote'], (remoteScope: Pick<Context, 'effect' | 'remote'>) => {
    remoteScope.effect(() => remoteScope.remote.$on('plugin-manager/changed', () => {
      syncSubplugins()
    }), `${NS}: subplugins remote`)
  })

  let pageExpanded = prefs.local.getSnapshot().defaultExpanded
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

  ctx.effect(() => ctx.slots.inject(HEADER_UTILITIES_SLOT, () => ctx.slots.register({
    name: HEADER_UTILITIES_SLOT,
    id: NS,
    order: HEADER_ORDER,
    locale: NS,
  }, ({ t }) => createElement(ActivityHeaderPill, {
    hub,
    dialog,
    t,
  }))), `${NS}: ${HEADER_UTILITIES_SLOT}`)
}

export { createActivityHub, footerState } from './hub.js'
export { createPreferencesStore, PREF_KEYS } from './preferences.js'
export * from './protocol.js'
