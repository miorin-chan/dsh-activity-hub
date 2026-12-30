import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { InteractionPanel, InteractionSource, type PanelTrigger } from '@miorin/dsh-interaction-ui'
import { callArguments, operation, type Decision, type Inbox, type Request } from './inbox.js'
import type { APPROVAL_NS } from './locale.js'

export interface Selection extends PanelTrigger {
  p: Request
  row: HTMLButtonElement
  title: string
  name: string
  workspace?: string
}

type Props = PropsLocale<typeof APPROVAL_NS> & {
  ctx: Pick<Context, 'sessions'>, inbox: Inbox, active: Selection,
  onExit: (decision?: Decision, navigate?: boolean) => void,
  focusHeading: () => void,
}

type Exit = { decision?: Decision, navigate?: boolean }

export function Review({ ctx, inbox, active, t, onExit, focusHeading }: Props) {
  const { p, row, title, name, workspace } = active
  const body = useRef<HTMLDivElement>(null)
  const rawBlock = useRef<HTMLPreElement>(null)
  const savedScroll = useRef(0)
  const [raw, toggle] = useState(false)
  const rawId = useId()
  const history = p.callId ? ctx.sessions.binding(p.sessionId)?.eventSource : undefined
  const args = useSyncExternalStore(cb => history?.subscribe(cb) ?? (() => {}), () => callArguments(p, history?.getSnapshot()))
  const command = operation(p, args)
  const current = useSyncExternalStore(inbox.subscribe, () => inbox.current(p))
  const [expired, expire] = useState(false)
  const [status, setStatus] = useState<'idle' | 'sending' | 'failed'>('idle')
  const [exit, setExit] = useState<Exit>()
  const sending = status === 'sending'
  const busy = sending || !!exit
  const stale = expired || (!current && !busy)
  useLayoutEffect(() => { if (stale) expire(true) }, [stale])
  useLayoutEffect(() => {
    const scroll = body.current!
    if (raw && rawBlock.current) {
      scroll.scrollTop += rawBlock.current.getBoundingClientRect().top - scroll.getBoundingClientRect().top
    } else scroll.scrollTop = savedScroll.current
  }, [raw])

  async function decide(choice: Decision) {
    if (busy || stale) return
    setStatus('sending')
    // The inbox rechecks identity and owns the synchronous per-request submission lock.
    if (await inbox.answer(p, choice)) setExit({ decision: choice })
    else setStatus('failed')
  }
  function navigate() { if (!busy) setExit({ navigate: true }) }

  return <InteractionPanel anchor={row} trigger={active} layout="detached-pair"
    phase={exit ? 'closing' : sending ? 'submitting' : stale ? 'expired' : 'ready'}
    title={stale ? t('closed') : sending && !exit ? t('sending') : t('review')}
    closeLabel={t('close')} bodyLabel={t('details')} bodyRef={body}
    onRequestClose={() => setExit({})}
    onAfterClose={() => onExit(exit?.decision, exit?.navigate)}
    restoreFocus={() => {
      if (exit?.navigate) return true
      if (!exit?.decision && inbox.current(p) && row.isConnected && row.getClientRects().length) return false
      focusHeading()
      return true
    }}
    source={<InteractionSource name={name} workspace={workspace} label={t('openSession')} disabled={busy} onOpen={navigate} />}
    feedback={status === 'failed' && !stale ? t('failed') : null}
    footer={!stale && <button type="button" aria-expanded={raw} aria-controls={rawId} disabled={busy}
      onClick={() => { if (!raw) savedScroll.current = body.current!.scrollTop; toggle(!raw) }}>{raw ? '▾' : '▸'} {t('raw')}</button>}
    actions={stale ? <button type="button" data-primary="" key="close" onClick={() => setExit({})}>{t('close')}</button> : <>
      <button type="button" data-choice="rejected" disabled={busy} onClick={e => { if (e.isTrusted) void decide('rejected') }}>{t('reject')}</button>
      <button type="button" data-primary="" data-choice="allowed-once" disabled={busy} onClick={e => { if (e.isTrusted) void decide('allowed-once') }}>{t('allow')}</button>
    </>}>
    <style>{`
      .dai-details pre { padding:12px 14px; white-space:pre-wrap; overflow-wrap:anywhere; font:13px/20px ui-monospace,monospace; background:var(--dsw-alias-interactive-bg-hover); border-radius:12px }
      .dai-details p { margin-top:10px; line-height:22px; white-space:pre-wrap }
      .dai-details pre[id] { margin-top:12px; font-size:12px }
      .dai-details .dai-hint { margin-top:10px; color:var(--dsw-alias-state-warn-primary); font-size:13px; line-height:22px; text-align:start }
      .short .dai-details pre { padding:6px 8px }
    `}</style>
    <div className="dai-details">
      <pre dir="ltr">{p.toolName}{command ? `\n${command}` : ''}</pre>
      {title !== p.toolName && <p dir="auto">{title}</p>}
      {!command && !stale && <button type="button" className="dai-hint" disabled={busy} onClick={navigate}>{t('unavailable')} ↗</button>}
      {raw && <pre dir="ltr" ref={rawBlock} id={rawId}>{JSON.stringify({ sessionId: p.sessionId, toolName: p.toolName,
        callId: p.callId, reason: p.reason, displayReason: p.displayReason }, null, 2)}{args && `\n\n${args}`}</pre>}
    </div>
  </InteractionPanel>
}
