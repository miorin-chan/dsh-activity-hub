import {
  defaultToneFor,
  isHostObservable,
  normalizeItem,
  normalizeStatus,
  type ActivityActivateContext,
  type ActivityItem,
  type ActivitySource,
  type ActivitySourceStatus,
  type ActivitySurfaceState,
  type ActivityTone,
  type ActivityUrgency,
  type ReadableSource,
  type SidebarActivityHubV1,
} from './protocol.js'

const URGENCY_RANK: Record<ActivityUrgency, number> = { attention: 4, warning: 3, active: 2, info: 1 }

export interface HubRow {
  readonly key: string
  readonly sourceId: string
  readonly sourceOrder: number
  readonly item: ActivityItem
}

interface HubStatusNotice {
  readonly sourceId: string
  readonly message: string
}

interface HubOverlayEntry {
  readonly sourceId: string
  readonly renderOverlay: NonNullable<ActivitySource['renderOverlay']>
}

interface HubProjection {
  readonly rows: readonly HubRow[]
  readonly total: number
  readonly hasLazySource: boolean
  readonly incomplete: boolean
  readonly tone: ActivityTone
  readonly keepMounted: boolean
  readonly statuses: readonly HubStatusNotice[]
  readonly overlays: readonly HubOverlayEntry[]
  readonly attentionKeys: readonly string[]
}

export function footerState(view: HubProjection, wide: boolean, hideWhenEmpty: boolean) {
  // A disconnected feed can only be refreshed by opening the rail popover.
  const empty = !view.rows.length && !view.statuses.length && !view.incomplete
  const hidden = hideWhenEmpty && empty && !view.keepMounted && (wide || !view.hasLazySource)
  const count = view.incomplete && !view.total ? undefined : view.total
  return { empty, hidden, count }
}

interface RegisteredSource {
  readonly source: ActivitySource
  readonly order: number
  items: readonly ActivityItem[]
  status?: ActivitySourceStatus
  keepMounted: boolean
  stopFeed?: () => void
  stopKeepMounted?: () => void
}

export interface ActivityHubController {
  readonly api: SidebarActivityHubV1
  readonly projection: ReadableSource<HubProjection>
  setWide(wide: boolean): void
  setPopoverOpen(open: boolean): void
  activate(sourceId: string, itemId: string, context: ActivityActivateContext): void
  dispose(): void
}

function normalizeItems(raw: unknown): ActivityItem[] {
  if (!Array.isArray(raw)) return []
  const items = new Map<string, ActivityItem>()
  for (const candidate of raw) {
    const item = normalizeItem(candidate)
    if (item && !items.has(item.id)) items.set(item.id, item)
  }
  return [...items.values()]
}

function compareRows(a: HubRow, b: HubRow): number {
  const time = a.item.timestamp - b.item.timestamp
  return URGENCY_RANK[b.item.urgency] - URGENCY_RANK[a.item.urgency]
    || (a.item.urgency === 'attention' ? time : -time)
    || a.sourceOrder - b.sourceOrder
    || a.key.localeCompare(b.key)
}

function project(entries: Iterable<RegisteredSource>, previous: readonly HubRow[]): HubProjection {
  const rows: HubRow[] = []
  const receipts: HubRow[] = []
  const statuses: HubStatusNotice[] = []
  const overlays: HubOverlayEntry[] = []
  let keepMounted = false
  let hasLazySource = false
  let incomplete = false

  // Stable sort preserves registration order for equally weighted notices and overlays.
  for (const entry of [...entries].sort((a, b) => a.order - b.order)) {
    const { source: { id: sourceId, renderOverlay }, status } = entry
    if (entry.source.subscribeWhen === 'surface-visible') {
      hasLazySource = true
      if (!entry.stopFeed) incomplete = true
    }
    if (status && status.phase !== 'ready') incomplete = true
    keepMounted ||= entry.keepMounted
    if (renderOverlay) overlays.push({ sourceId, renderOverlay })
    if (status && status.phase !== 'ready' && status.message) statuses.push({ sourceId, message: status.message })
    for (const item of entry.items) {
      const row = { key: `${sourceId}:${item.id}`, sourceId, sourceOrder: entry.order, item }
      if (item.receipt) receipts.push(row)
      else rows.push(row)
    }
  }

  rows.sort(compareRows)
  const total = rows.length
  const tone = defaultToneFor(rows[0]?.item.urgency ?? 'info')
  const attentionKeys = rows.filter(row => row.item.urgency === 'attention').map(row => row.key)

  // The last projection already records every position. Receipts never contribute to live counts.
  if (receipts.length) {
    const positions = new Map(previous.map((row, index) => [row.key, index]))
    const position = (row: HubRow) => positions.get(row.key) ?? 0
    receipts.sort((a, b) => position(a) - position(b))
    for (const receipt of receipts) rows.splice(position(receipt), 0, receipt)
  }
  return { rows, total, tone, attentionKeys, keepMounted, statuses, overlays, hasLazySource, incomplete }
}

function observable<T>(getSnapshot: () => T) {
  const listeners = new Set<() => void>()
  const source: ReadableSource<T> = {
    getSnapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
  return {
    source,
    notify() {
      for (const listener of listeners) {
        try { listener() } catch { /* A collector must not interrupt other listeners. */ }
      }
    },
    clear: () => listeners.clear(),
  }
}

/** Subscribe before sampling. Ignore synchronous setup events and late callbacks after teardown. */
function watch<T>(source: ReadableSource<T>, update: (value: T | undefined) => void, notify: () => void) {
  let active = false
  const read = () => {
    try { update(source.getSnapshot()) } catch { update(undefined) }
  }
  let stop: () => void
  try {
    stop = source.subscribe(() => {
      if (!active) return
      read()
      notify()
    })
  } catch {
    update(undefined)
    return
  }
  read()
  active = true
  return () => {
    active = false
    try { stop() } catch { /* Finish detaching other streams even if one fails. */ }
  }
}

export function createActivityHub(): ActivityHubController {
  const sources = new Map<string, RegisteredSource>()
  let disposed = false
  let surface: ActivitySurfaceState = { wide: false, popoverOpen: false, listVisible: false }
  let projection = project([], [])
  const views = observable(() => projection)
  const surfaces = observable(() => surface)

  function rebuild() {
    if (disposed) return
    projection = project(sources.values(), projection.rows)
    views.notify()
  }

  function attachFeed(entry: RegisteredSource) {
    if (entry.stopFeed) return
    const { items, status } = entry.source
    const stopItems = watch(items, value => { entry.items = normalizeItems(value) }, rebuild)
    const stopStatus = status && watch(status, value => { entry.status = normalizeStatus(value) }, rebuild)
    entry.stopFeed = () => {
      stopItems?.()
      stopStatus?.()
      entry.items = []
      entry.status = undefined
      entry.stopFeed = undefined
    }
  }

  function detach(entry: RegisteredSource) {
    sources.delete(entry.source.id)
    entry.stopFeed?.()
    entry.stopKeepMounted?.()
  }

  function updateSurface(wide: boolean, popoverOpen: boolean) {
    if (disposed || (surface.wide === wide && surface.popoverOpen === popoverOpen)) return
    const wasVisible = surface.listVisible
    surface = { wide, popoverOpen, listVisible: wide || popoverOpen }
    if (wasVisible === surface.listVisible) return surfaces.notify()
    // Sample after collectors start loading. Detach before they clear cached data on close.
    if (surface.listVisible) surfaces.notify()
    for (const entry of sources.values()) {
      if (entry.source.subscribeWhen !== 'surface-visible') continue
      if (surface.listVisible) attachFeed(entry)
      else entry.stopFeed?.()
    }
    if (!surface.listVisible) surfaces.notify()
    rebuild()
  }

  const api: SidebarActivityHubV1 = {
    version: 1,
    surface: surfaces.source,
    registerSource(source) {
      if (disposed || typeof source?.id !== 'string' || !source.id.trim() || !isHostObservable(source.items)
        || (source.status !== undefined && !isHostObservable(source.status))
        || (source.keepMounted !== undefined && !isHostObservable(source.keepMounted))) return () => {}

      const existing = sources.get(source.id)
      if (existing) detach(existing)
      const entry: RegisteredSource = {
        source,
        order: typeof source.order === 'number' && Number.isFinite(source.order) ? source.order : 100,
        items: [],
        keepMounted: false,
      }
      sources.set(source.id, entry)
      // Overlays can outlive the visible feed, so their lifetime is the registration's.
      if (source.keepMounted) {
        entry.stopKeepMounted = watch(source.keepMounted, value => { entry.keepMounted = value === true }, rebuild)
      }
      if (source.subscribeWhen !== 'surface-visible' || surface.listVisible) attachFeed(entry)
      rebuild()
      return () => {
        if (sources.get(source.id) !== entry) return
        detach(entry)
        rebuild()
      }
    },
  }

  return {
    api,
    projection: views.source,
    setWide: wide => updateSurface(wide, !wide && surface.popoverOpen),
    setPopoverOpen: open => updateSurface(surface.wide, open),
    activate(sourceId, itemId, context) {
      try { sources.get(sourceId)?.source.onActivate?.(itemId, context) } catch { /* Isolate collector errors. */ }
    },
    dispose() {
      disposed = true
      for (const entry of sources.values()) detach(entry)
      projection = project([], [])
      views.clear()
      surfaces.clear()
    },
  }
}
