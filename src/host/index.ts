/**
 * Host half of `@miorin/dsh-activity-hub`.
 *
 * Provides `ctx.dshActivityHubHost` so subpath collector rows register their
 * active state immediately without blocking on a top-level `inject`. Exposes:
 *   - `GET /api/dsh-activity-hub.subplugins` for live browser hot-toggle
 *   - `GET /api/dsh-activity-hub.jobs` (SSE), mounted only while `background-jobs` is active
 */

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-connection'
import type { JobId, JobView } from '@deepseek-ai/dsh-jobs'
import type { SessionStore } from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-settings'
import z from '@deepseek-ai/schemastery'
import { createLatestSseResponse, jsonResponse, registerFetchRoute } from '@miorin/dsh-http-bridge/host'
import type {} from '../lib/approval.js'
import type {} from '../lib/background-jobs.js'
import { JOBS_PATH, type ActiveJob } from '../lib/jobs.js'
import type {} from '../lib/question.js'
import {
  SUBPLUGIN_JOBS,
  SUBPLUGINS_PATH,
  type ActivityHubHostService,
} from '../lib/subplugins.js'

export const Config = z.object({
  autoExpandAttention: z.boolean().default(true).volatile(),
})

// Client and Host both declare `sessions` on Cordis Context.
type HostContext = Pick<Context, 'connection' | 'effect' | 'jobs'> & { sessions: SessionStore }

function toActiveJob({ id, label, owner, startedAt, status }: JobView): ActiveJob | undefined {
  if (status === 'running' || status === 'stopping') return { id, label, owner, startedAt, status }
}

export function createHostSubpluginRegistry(): ActivityHubHostService {
  const counts = new Map<string, number>()
  const listeners = new Set<() => void>()

  const notify = (): void => {
    for (const listener of [...listeners]) {
      try { listener() } catch { /* Isolate listener errors from other rows. */ }
    }
  }

  return {
    activate(id: string) {
      const key = id.trim()
      if (key === '') return () => {}
      const prev = counts.get(key) ?? 0
      counts.set(key, prev + 1)
      if (prev === 0) notify()
      let disposed = false
      return () => {
        if (disposed) return
        disposed = true
        const current = counts.get(key) ?? 0
        if (current <= 1) {
          counts.delete(key)
          if (current === 1) notify()
        } else {
          counts.set(key, current - 1)
        }
      }
    },
    list() {
      return [...counts.keys()].sort()
    },
    isActive(id: string) {
      return (counts.get(id.trim()) ?? 0) > 0
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}

function mountJobsFeed(ctx: HostContext): () => void {
  const jobs = ctx.jobs
  const active = new Map<JobId, ActiveJob>()
  const existing = [
    ...jobs.list(),
    ...ctx.sessions.list().flatMap(({ id }) => jobs.list(id).filter(job => job.owner === id)),
  ]
  for (const job of existing.map(toActiveJob)) {
    if (job) active.set(job.id, job)
  }

  const encoder = new TextEncoder()
  const subscribers = new Set<() => void>()
  let frame: Uint8Array | undefined
  const roster = {
    getFrame() {
      if (frame === undefined) {
        const rows = [...active.values()].sort((left, right) => right.startedAt - left.startedAt)
        frame = encoder.encode(`data: ${JSON.stringify(rows)}\n\n`)
      }
      return frame
    },
    subscribe(send: () => void) {
      subscribers.add(send)
      return () => { subscribers.delete(send) }
    },
  }

  const unwatch = jobs.events.subscribe({ owners: 'all' }, event => {
    if (event.type === 'output' || event.type === 'progress') return
    const job = event.type === 'removed' ? undefined : toActiveJob(event.job)
    if (job) active.set(job.id, job)
    else if (!active.delete(event.job.id)) return

    frame = undefined
    for (const send of subscribers) send()
  })

  // Pass `ctx.connection` so toggling the sub-plugin unregisters cleanly without piling effects onto `ctx`.
  const unroute = registerFetchRoute(ctx.connection, {
    path: JOBS_PATH,
    methods: ['GET'],
    requestBody: 'buffered',
    description: 'dsh-activity-hub: background jobs watch route',
    handle: (_request, { signal }) => createLatestSseResponse(roster, { signal }),
  })

  let disposed = false
  return () => {
    if (disposed) return
    disposed = true
    unwatch()
    subscribers.clear()
    void unroute()
  }
}

export function apply(ctx: Pick<Context, 'fiber' | 'inject' | 'provide'>): void {
  ctx.inject(['settings'], (scope: Pick<Context, 'settings' | 'effect'>) => {
    scope.effect(() => scope.settings.configure({ auto: false }, ctx.fiber))
  })

  const registry = createHostSubpluginRegistry()
  ctx.provide('dshActivityHubHost', registry)

  ctx.inject(['connection'], (connScope: Pick<Context, 'connection' | 'effect'>) => {
    registerFetchRoute(connScope, {
      path: SUBPLUGINS_PATH,
      methods: ['GET'],
      requestBody: 'buffered',
      description: 'dsh-activity-hub: subplugins route',
      handle: () => jsonResponse({ subplugins: registry.list() }),
    })
  })

  ctx.inject(['connection', 'jobs', 'sessions'], (jobsScope: HostContext) => {
    jobsScope.effect(() => {
      let stopJobs: (() => void) | undefined
      const sync = (): void => {
        const want = registry.isActive(SUBPLUGIN_JOBS)
        if (want && stopJobs === undefined) stopJobs = mountJobsFeed(jobsScope)
        else if (!want && stopJobs !== undefined) {
          const stop = stopJobs
          stopJobs = undefined
          stop()
        }
      }
      const unsub = registry.subscribe(sync)
      sync()
      return () => {
        unsub()
        stopJobs?.()
        stopJobs = undefined
      }
    }, 'dsh-activity-hub: background jobs feed')
  })
}
