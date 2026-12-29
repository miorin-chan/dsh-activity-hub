import type { Context } from '@deepseek-ai/cordis'
import type { SessionEventWindow } from '@deepseek-ai/dsh-api-session-controller/client'
import type { ApprovalDecision, PendingApproval } from '@deepseek-ai/dsh-client-ui-approval/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'

export type Request = PendingApproval
export type Decision = Extract<ApprovalDecision, 'allowed-once' | 'rejected'>
export type Entry = { id: number, request: Request, since: number, receipt?: Decision }
type Pending = Context['uiSession']['pendingInteractions']

/** Keys can be reused by a new client generation. Only the exact selected object may answer. */
export function createInbox(source: Pending, nextId: () => number = counter()) {
  let rows: Entry[] = []
  let disposed = false
  const listeners = new Set<() => void>()
  const held = new Set<Request>()
  const sending = new Set<Request>()
  const expiry = new Map<Request, number>()
  const known = new WeakMap<Request, Entry>()
  const nativeCards = new WeakSet<Request>()
  function current(p: Request) {
    return !disposed && p.kind === 'approval' && source.getSnapshot().get(p.sessionId) === p && p.answerable
  }
  function refresh() {
    if (disposed) return
    const pending = source.getSnapshot()
    const next = rows.filter(({ request: p }) => current(p) || held.has(p) || sending.has(p) || expiry.has(p))
    const visible = new Set(next.map(row => row.request))
    for (const [id, p] of pending) {
      if (p.kind !== 'approval' || p.sessionId !== id || !p.answerable || visible.has(p)) continue
      const row = known.get(p) ?? { id: nextId(), request: p, since: Date.now() }
      known.set(p, row)
      next.push(row)
    }
    rows = next
    for (const notify of listeners) notify()
  }
  function expire() {
    if (held.size) return
    for (const [p, time] of expiry) if (time <= Date.now()) expiry.delete(p)
    refresh()
  }
  const timers = new Set<ReturnType<typeof setTimeout>>()
  const stop = source.subscribe(refresh)
  refresh()
  return {
    current,
    nativeOpen: (p: Request) => nativeCards.has(p),
    showNative(p: Request, open: boolean) {
      if (!current(p)) return
      if (open) nativeCards.add(p)
      else nativeCards.delete(p)
      for (const notify of listeners) notify()
    },
    getSnapshot: () => rows,
    subscribe(fn: () => void) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
    hold(p: Request) {
      held.add(p)
      return () => { held.delete(p); expire() }
    },
    async answer(p: Request, choice: Decision) {
      if (!current(p) || sending.has(p) || expiry.has(p) || !held.has(p)) return false
      if (choice !== 'allowed-once' && choice !== 'rejected') return false
      sending.add(p)
      try {
        await p.answer(choice)
        return !disposed
      } catch {
        return false
      } finally {
        sending.delete(p)
      }
    },
    // Commit after the return animation, even if the host removed the request synchronously.
    receipt(p: Request, decision: Decision) {
      if (disposed) return
      expiry.set(p, Date.now() + 1300)
      rows = rows.map(row => row.request === p ? { ...row, receipt: decision } : row)
      const timer = setTimeout(() => { timers.delete(timer); expire() }, 1300)
      timers.add(timer)
      refresh()
    },
    dispose() {
      disposed = true
      stop()
      for (const timer of timers) clearTimeout(timer)
      listeners.clear()
      held.clear()
      expiry.clear()
      rows = []
    },
  }
}
export type Inbox = ReturnType<typeof createInbox>

export function counter() {
  let sequence = 0
  return () => ++sequence
}

/** Inspect only the already loaded event window for the request's session. Never infer by recency. */
export function callArguments(p: Request, history?: SessionEventWindow): string | undefined {
  if (!p.callId || !history) return
  const entries = history.entries
  for (let i = entries.length - 1; i >= 0; i--) {
    const { event } = entries[i]
    if (event.type === 'tool/call' && event.data.callId === p.callId) {
      return event.data.name === p.toolName ? event.data.arguments : undefined
    }
  }
}

export function operation(p: Request, raw?: string) {
  if (raw) {
    try {
      const args: unknown = JSON.parse(raw)
      if (args && typeof args === 'object') {
        const field = p.toolName === 'terminal_send' ? 'text' : 'command'
        const value = (args as Record<string, unknown>)[field]
        if (typeof value === 'string' && value.trim()) return value
      }
    } catch { /* Malformed arguments remain available as verbatim text. */ }
    return raw
  }
  return undefined
}
