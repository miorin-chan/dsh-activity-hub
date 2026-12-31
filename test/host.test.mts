import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apply, Config } from '../index.js'
import * as approvalRow from '../lib/approval.js'
import * as jobsRow from '../lib/background-jobs.js'
import { JOBS_PATH, parseActiveJobs } from '../lib/jobs.js'
import * as questionRow from '../lib/question.js'
import { parseSubpluginsPayload, SUBPLUGINS_PATH } from '../lib/subplugins.js'

function view(id: string, startedAt: number, owner?: string, status = 'running') {
  return { id, startedAt, owner, status, label: `Task ${id}`, kind: 'bash', output: { total: 0, earliest: 0 } }
}

interface PendingInject {
  readonly deps: readonly string[]
  readonly callback: (scope: MockScope) => void
  started: boolean
  disposed: boolean
  readonly cleanups: Array<() => unknown>
}

interface MockScope {
  readonly [key: string]: unknown
  effect(install: () => (() => unknown) | void): () => void
  provide(name: string, value: unknown): () => void
  inject(deps: readonly string[], callback: (scope: MockScope) => void): () => void
}

function createHostHarness(seed: ReturnType<typeof view>[] = []) {
  const services = new Map<string, unknown>()
  const injectors = new Set<PendingInject>()
  const rootCleanups: Array<() => unknown> = []
  const routes = new Map<string, { path: string; methods: string[]; fetch(req: Request): Promise<Response> }>()
  let listen: ((event: unknown) => void) | undefined

  const makeScope = (cleanups: Array<() => unknown>): MockScope => {
    const scope = new Proxy({}, {
      has(_target, prop) {
        return prop === 'effect' || prop === 'provide' || prop === 'inject' || services.has(String(prop))
      },
      get(_target, prop) {
        if (prop === 'effect') {
          return (install: () => (() => unknown) | void) => {
            const dispose = install()
            if (typeof dispose === 'function') {
              cleanups.push(dispose)
              return () => {
                const idx = cleanups.indexOf(dispose)
                if (idx >= 0) {
                  cleanups.splice(idx, 1)
                  void dispose()
                }
              }
            }
            return () => {}
          }
        }
        if (prop === 'provide') {
          return (name: string, value: unknown) => {
            services.set(name, value)
            flush()
            return () => {
              if (services.get(name) === value) services.delete(name)
            }
          }
        }
        if (prop === 'inject') {
          return (deps: readonly string[], callback: (child: MockScope) => void) => {
            const rec: PendingInject = { deps, callback, started: false, disposed: false, cleanups: [] }
            injectors.add(rec)
            const stop = () => {
              if (rec.disposed) return
              rec.disposed = true
              injectors.delete(rec)
              for (const fn of rec.cleanups.splice(0).reverse()) void fn()
            }
            cleanups.push(stop)
            flush()
            return () => {
              const idx = cleanups.indexOf(stop)
              if (idx >= 0) cleanups.splice(idx, 1)
              stop()
            }
          }
        }
        return services.get(String(prop))
      },
    }) as MockScope
    return scope
  }

  function flush(): void {
    let progressed = true
    while (progressed) {
      progressed = false
      for (const rec of [...injectors]) {
        if (rec.disposed || rec.started) continue
        if (rec.deps.every(dep => services.has(dep))) {
          rec.started = true
          progressed = true
          rec.callback(makeScope(rec.cleanups))
        }
      }
    }
  }

  services.set('sessions', { list: () => [{ id: 'a' }, { id: 'b' }] })
  services.set('jobs', {
    list: (owner?: string) => seed.filter(job => !job.owner || job.owner === owner),
    events: {
      subscribe(filter: unknown, listener: (event: unknown) => void) {
        assert.deepEqual(filter, { owners: 'all' })
        listen = listener
        return () => { listen = undefined }
      },
    },
  })
  services.set('connection', {
    fetch: {
      register(entry: { path: string; methods: string[]; fetch(req: Request): Promise<Response> }) {
        routes.set(entry.path, entry)
        return async () => {
          if (routes.get(entry.path) === entry) routes.delete(entry.path)
        }
      },
    },
  })

  const root = makeScope(rootCleanups)
  return {
    root,
    child() {
      const cleanups: Array<() => unknown> = []
      const scope = makeScope(cleanups)
      return {
        scope,
        async dispose() {
          for (const fn of cleanups.splice(0).reverse()) await fn()
        },
      }
    },
    emit(event: unknown) { listen?.(event) },
    listening: () => listen !== undefined,
    route: (path: string) => routes.get(path),
    async readSubplugins() {
      const route = routes.get(SUBPLUGINS_PATH)
      assert.ok(route)
      const res = await route.fetch(new Request(`http://localhost${SUBPLUGINS_PATH}`))
      assert.equal(res.status, 200)
      const parsed = parseSubpluginsPayload(await res.json())
      assert.ok(parsed)
      return parsed
    },
    async openJobs(signal?: AbortSignal) {
      const route = routes.get(JOBS_PATH)
      assert.ok(route)
      const response = await route.fetch(new Request(`http://localhost${JOBS_PATH}`, { signal }))
      assert.match(response.headers.get('content-type') ?? '', /^text\/event-stream/)
      assert.equal(response.headers.get('cache-control'), 'no-store, no-transform')
      return response.body!.getReader()
    },
    async dispose() {
      for (const rec of [...injectors].reverse()) {
        rec.disposed = true
        for (const fn of rec.cleanups.splice(0).reverse()) await fn()
      }
      injectors.clear()
      for (const fn of rootCleanups.splice(0).reverse()) await fn()
    },
  }
}

async function readRows(reader: ReadableStreamDefaultReader<Uint8Array>) {
  const next = await reader.read()
  assert.equal(next.done, false)
  const frame = new TextDecoder().decode(next.value)
  assert.match(frame, /^data: .*\n\n$/)
  const rows = parseActiveJobs(frame.slice(6))
  assert.ok(rows)
  return rows
}

test('the hub exposes only the attention policy as a volatile setting', async () => {
  const config = Config({})
  assert.deepEqual(Object.keys(config), ['autoExpandAttention'])
  assert.equal(config.autoExpandAttention.get(), true)
  assert.equal(Config({ autoExpandAttention: false }).autoExpandAttention.get(), false)
  assert.throws(() => Config({ autoExpandAttention: 1 }), /autoExpandAttention expected boolean/)

  const host = createHostHarness()
  apply(host.root as unknown as Parameters<typeof apply>[0])
  let configured = false
  host.root.provide('settings', {
    configure(options: unknown) {
      assert.deepEqual(options, { auto: false })
      configured = true
      return () => { configured = false }
    },
  })
  assert.equal(configured, true)
  await host.dispose()
  assert.equal(configured, false)
})

test('subpath host entries omit top-level inject and bind cleanly before or after root apply', async () => {
  for (const mod of [jobsRow, approvalRow, questionRow]) {
    assert.equal('inject' in mod, false)
    assert.equal(typeof mod.apply, 'function')
  }

  const host = createHostHarness()
  const approval = host.child()
  approvalRow.apply(approval.scope as unknown as Parameters<typeof approvalRow.apply>[0])
  assert.equal(host.route(SUBPLUGINS_PATH), undefined)

  apply(host.root as unknown as Parameters<typeof apply>[0])
  assert.deepEqual(await host.readSubplugins(), ['approval'])
  assert.equal(host.route(JOBS_PATH), undefined)
  assert.equal(host.listening(), false)

  const question = host.child()
  questionRow.apply(question.scope as unknown as Parameters<typeof questionRow.apply>[0])
  assert.deepEqual(await host.readSubplugins(), ['approval', 'question'])

  await approval.dispose()
  assert.deepEqual(await host.readSubplugins(), ['question'])
  await question.dispose()
  assert.deepEqual(await host.readSubplugins(), [])
  await host.dispose()
})

test('jobs SSE route mounts reactively with background-jobs row, streams updates, and tears down cleanly', async () => {
  const shared = view('shared', 1)
  const a = view('a-started', 2, 'a')
  const b = view('b-started', 3, 'b', 'stopping')
  const finished = view('finished', 4, 'b', 'completed')
  const host = createHostHarness([shared, a, b, finished])
  apply(host.root as unknown as Parameters<typeof apply>[0])

  assert.equal(host.route(JOBS_PATH), undefined)
  assert.equal(host.listening(), false)

  const jobs = host.child()
  jobsRow.apply(jobs.scope as unknown as Parameters<typeof jobsRow.apply>[0])
  assert.deepEqual(await host.readSubplugins(), ['background-jobs'])
  assert.ok(host.route(JOBS_PATH))
  assert.equal(host.listening(), true)

  const abort = new AbortController()
  const reader = await host.openJobs(abort.signal)
  const ids = async () => (await readRows(reader)).map(job => job.id)
  const newlyStarted = view('newly-registered', 5, 'another-live-owner')

  try {
    assert.deepEqual(await ids(), [b.id, a.id, shared.id])

    host.emit({ type: 'registered', job: newlyStarted })
    assert.deepEqual(await ids(), [newlyStarted.id, b.id, a.id, shared.id])

    host.emit({ type: 'output', id: a.id, total: 10 })
    host.emit({ type: 'progress', job: { ...a, progress: 'Rebuilding' } })
    host.emit({ type: 'stopping', job: { ...a, status: 'stopping' } })
    const rows = await readRows(reader)
    assert.equal(rows.find(job => job.id === a.id)?.status, 'stopping')
    assert.deepEqual(Object.keys(rows[0]).sort(), ['id', 'label', 'owner', 'startedAt', 'status'])

    host.emit({ type: 'settled', job: { ...b, status: 'killed' } })
    assert.deepEqual(await ids(), [newlyStarted.id, a.id, shared.id])
    host.emit({ type: 'removed', job: shared })
    assert.deepEqual(await ids(), [newlyStarted.id, a.id])

    const pendingAborted = reader.read()
    abort.abort()
    assert.equal((await pendingAborted).done, true)

    const otherReader = await host.openJobs()
    assert.deepEqual((await readRows(otherReader)).map(job => job.id), [newlyStarted.id, a.id])
    const pendingOther = otherReader.read()
    await jobs.dispose()
    assert.equal((await pendingOther).done, true)
    assert.equal(host.route(JOBS_PATH), undefined)
    assert.equal(host.listening(), false)
    assert.deepEqual(await host.readSubplugins(), [])
  } finally {
    await host.dispose()
  }
})

test('payload validators accept valid snapshots and reject malformed or settled entries', () => {
  assert.deepEqual(parseSubpluginsPayload({ subplugins: ['question', ' approval ', 'question', ''] }), ['approval', 'question'])
  assert.equal(parseSubpluginsPayload(null), null)
  assert.equal(parseSubpluginsPayload([]), null)
  assert.equal(parseSubpluginsPayload({ subplugins: 'approval' }), null)
  assert.equal(parseSubpluginsPayload({ subplugins: [1] }), null)

  assert.deepEqual(parseActiveJobs('[]'), [])
  assert.equal(parseActiveJobs('data: missing payload'), undefined)
  assert.equal(parseActiveJobs(JSON.stringify([view('finished', 1, 'a', 'failed')])), undefined)
  assert.equal(parseActiveJobs(JSON.stringify([{ ...view('invalid-owner', 1), owner: 1 }])), undefined)
})
