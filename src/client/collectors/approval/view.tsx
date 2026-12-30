import { useLayoutEffect, useSyncExternalStore } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { PropsLocale, PropsRenderFactories } from '@deepseek-ai/dsh-client-ui-slots/client'
import { ComposerNotice } from '@miorin/dsh-interaction-ui'
import type { ActivityOverlayContext, ReadableSource } from '../../protocol.js'
import type { Inbox, Request } from './inbox.js'
import { APPROVAL_NS } from './locale.js'
import { Review, type Selection } from './review.js'

export function reason(ctx: Pick<Context, 'locale'>, p: Request): string {
  return (p.displayReason && ctx.locale.resolveText(p.displayReason)) || p.reason || p.toolName
}

export interface ActiveReview extends Selection {
  readonly entryId: number
}

/** Public slot anchors scope the style to the elected tool request. The built-in card
 * remains available in the conversation, including when the sidebar is off-screen. */
export function CurrentApproval({ ctx, t, matched: p, renderFactorySlot, inbox }:
  PropsLocale<typeof APPROVAL_NS> & PropsRenderFactories & { ctx: Pick<Context, 'locale'>, inbox: Inbox, matched: Request }) {
  const open = useSyncExternalStore(inbox.subscribe, () => inbox.nativeOpen(p))
  return <ComposerNotice key={p.key} label={open ? t('close') : t('inbox')} summary={p.toolName}
    expanded={open} onToggle={next => inbox.showNative(p, next)}>
    {open && renderFactorySlot('conversation.approval.card', {
      requestKey: p.key, title: reason(ctx, p), callId: p.callId,
      canAnswer: () => inbox.current(p),
      onAllow: async () => { if (inbox.current(p)) await p.answer('allowed-once') },
      onReject: async () => { if (inbox.current(p)) await p.answer('rejected') },
    })}
  </ComposerNotice>
}

export function ApprovalOverlayHost({ ctx, inbox, selection, clear, overlay }: {
  ctx: Pick<Context, 'locale' | 'sessions' | 'uiWorkspace'>
  inbox: Inbox
  selection: ReadableSource<ActiveReview | undefined>
  clear: () => void
  overlay: ActivityOverlayContext
}) {
  const active = useSyncExternalStore(selection.subscribe, selection.getSnapshot)
  useSyncExternalStore(ctx.locale.subscribe.bind(ctx.locale), ctx.locale.getSnapshot.bind(ctx.locale))
  const t = ctx.locale.bind(APPROVAL_NS)

  useLayoutEffect(() => {
    if (active) return inbox.hold(active.p)
  }, [active, inbox])

  if (!active) return null
  return <Review
    key={active.entryId}
    ctx={ctx}
    inbox={inbox}
    t={t}
    active={active}
    onExit={(decision, navigate) => {
      if (decision) inbox.receipt(active.p, decision)
      clear()
      if (navigate) {
        overlay.closePopover()
        inbox.showNative(active.p, true)
        ctx.uiWorkspace.openSession(active.p.sessionId)
      }
    }}
    focusHeading={overlay.focusHeading}
  />
}
