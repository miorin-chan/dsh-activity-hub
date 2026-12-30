import { createElement } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { TranslateNS } from '@deepseek-ai/dsh-client-locale/client'
import type { ComposerChainProps } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { PluginContext } from '../../index.js'
import type { ActivityItem, ActivitySource, ReadableSource, SidebarActivityHubV1 } from '../../protocol.js'
import { createStateSource, disposeFork } from '../shared.js'
import { counter, createInbox, type Entry, type Inbox } from './inbox.js'
import { APPROVAL_LABELS, APPROVAL_NS } from './locale.js'
import { ApprovalOverlayHost, CurrentApproval, reason, type ActiveReview } from './view.js'

type ApprovalContext = PluginContext & Pick<Context, 'sessions' | 'workspaces' | 'uiSession' | 'uiWorkspace'>

export const APPROVAL_SOURCE_ID = 'dsh-activity-hub.approval'
const COMPOSER_SLOT = 'conversation.composer'

function formatAge(t: TranslateNS<typeof APPROVAL_NS>, since: number, now: number): string {
  const minutes = Math.floor((now - since) / 60000)
  if (minutes < 1) return t('justNow')
  if (minutes < 60) return t('minutes', { count: minutes })
  return t('hours', { count: Math.floor(minutes / 60) })
}

// The hub breaks equal timestamps by string key. Preserve FIFO even across 9 -> 10.
function rowId(entry: Entry): string {
  return String(entry.id).padStart(16, '0')
}

function createApprovalFeed(
  ctx: ApprovalContext,
  inbox: Inbox,
  selection: ReadableSource<ActiveReview | undefined>,
): ReadableSource<readonly ActivityItem[]> & { dispose(): void } {
  const listeners = new Set<() => void>()
  let snapshot: readonly ActivityItem[] = []
  let timer: ReturnType<typeof setInterval> | undefined
  let disposed = false

  const syncTimer = (hasPending: boolean): void => {
    if (hasPending && timer === undefined) {
      timer = setInterval(rebuild, 15000)
    } else if (!hasPending && timer !== undefined) {
      clearInterval(timer)
      timer = undefined
    }
  }

  const rebuild = (): void => {
    if (disposed) return
    const t = ctx.locale.bind(APPROVAL_NS)
    const sessions = ctx.sessions.list.getSnapshot()
    const rows = inbox.getSnapshot()
    const activeId = selection.getSnapshot()?.entryId
    const now = Date.now()

    let pendingCount = 0
    snapshot = rows.map((entry: Entry): ActivityItem => {
      const { request: p, receipt } = entry
      if (!receipt) pendingCount += 1
      const sessionTitle = sessions.byId[p.sessionId]?.displayTitle || p.sessionId
      const title = reason(ctx, p)
      const outcome = receipt === 'allowed-once' ? t('allowed') : t('rejected')
      return {
        id: rowId(entry), subtitle: sessionTitle, timestamp: entry.since, urgency: 'attention',
        title,
        kindLabel: t('kindTag'),
        meta: receipt ? outcome : formatAge(t, entry.since, now),
        tone: receipt === 'allowed-once' ? 'success' : receipt === 'rejected' ? 'error' : 'warn',
        interactive: receipt === undefined,
        active: activeId === entry.id,
        receipt: receipt === 'allowed-once' ? 'success' : receipt === 'rejected' ? 'error' : undefined,
        tooltip: `${title}\n${sessionTitle}`,
        ariaHasPopup: 'dialog',
        sessionId: p.sessionId,
      }
    })
    syncTimer(pendingCount > 0)
    for (const listener of listeners) listener()
  }

  const unsubInbox = inbox.subscribe(rebuild)
  const unsubSessions = ctx.sessions.list.subscribe(rebuild)
  const unsubLocale = ctx.locale.subscribe(rebuild)
  const unsubSelection = selection.subscribe(rebuild)
  rebuild()

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    dispose() {
      disposed = true
      syncTimer(false)
      snapshot = []
      unsubInbox()
      unsubSessions()
      unsubLocale()
      unsubSelection()
      listeners.clear()
    },
  }
}

function startBridge(ctx: ApprovalContext, nextId: () => number, keepMounted: ReturnType<typeof createStateSource<boolean>>) {
  const selection = createStateSource<ActiveReview | undefined>(undefined)
  selection.subscribe(() => keepMounted.set(selection.getSnapshot() !== undefined))
  const inbox = createInbox(ctx.uiSession.pendingInteractions, nextId)
  const feed = createApprovalFeed(ctx, inbox, selection)
  const uncomposer = ctx.slots.inject(COMPOSER_SLOT, () => ctx.slots.register({
    name: COMPOSER_SLOT,
    priority: 0,
    locale: APPROVAL_NS,
    select: ({ pendingInteraction: p }: ComposerChainProps) => p?.kind === 'approval' ? p : null,
  }, props => createElement(CurrentApproval, { ...props, ctx, inbox })))
  return {
    selection, inbox, feed,
    dispose() {
      uncomposer()
      feed.dispose()
      inbox.dispose()
      selection.set(undefined)
      selection.dispose()
    },
  }
}

export function mountApproval(ctx: Pick<Context, 'inject'>, hub: SidebarActivityHubV1): () => void {
  const fork = ctx.inject(['sessions', 'workspaces', 'uiSession', 'uiWorkspace'], (scope: ApprovalContext) => {
    scope.effect(() => scope.locale.register(APPROVAL_NS, APPROVAL_LABELS), `${APPROVAL_NS}: locale`)
    scope.effect(() => {
      const nextId = counter()
      const keepMounted = createStateSource(false)
      let bridge: ReturnType<typeof startBridge> | undefined
      let disposed = false
      let subscribers = 0
      const stopBridge = (): void => {
        const previous = bridge
        bridge = undefined
        previous?.dispose()
      }

      const source: ActivitySource = {
        id: APPROVAL_SOURCE_ID,
        order: 10,
        subscribeWhen: 'always',
        // Keep listeners, timers, and the composer takeover inactive while unsubscribed.
        items: {
          getSnapshot: () => bridge?.feed.getSnapshot() ?? [],
          subscribe(listener) {
            if (disposed) return () => {}
            bridge ??= startBridge(scope, nextId, keepMounted)
            subscribers += 1
            const unsubscribe = bridge.feed.subscribe(() => listener())
            let active = true
            return () => {
              if (!active) return
              active = false
              unsubscribe()
              if (--subscribers === 0) stopBridge()
            }
          },
        },
        keepMounted,
        onActivate(itemId, { rowElement, event }) {
          if (!bridge) return
          const { inbox, selection } = bridge
          if (selection.getSnapshot() !== undefined) return
          const entry = inbox.getSnapshot().find(row => rowId(row) === itemId)
          if (!entry || entry.receipt || !inbox.current(entry.request)) return
          const p = entry.request
          const name = scope.sessions.list.getSnapshot().byId[p.sessionId]?.displayTitle || p.sessionId
          const workspace = scope.workspaces.list.getSnapshot().items.find(w => w.sessionIds.includes(p.sessionId))?.title
          selection.set({
            entryId: entry.id,
            row: rowElement,
            clientX: event.clientX,
            clientY: event.clientY,
            detail: event.detail,
            p,
            title: reason(scope, p),
            name,
            workspace,
          })
        },
        renderOverlay(overlay) {
          if (!bridge) return null
          const { inbox, selection } = bridge
          return createElement(ApprovalOverlayHost, { ctx: scope, inbox, selection, clear: () => selection.set(undefined), overlay })
        },
      }
      const unregister = hub.registerSource(source)
      return () => {
        disposed = true
        unregister()
        stopBridge()
        keepMounted.dispose()
      }
    }, `${APPROVAL_NS}: source`)
  })
  return () => disposeFork(fork)
}
