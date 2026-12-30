import {
  defaultToneFor,
  isHostObservable,
  normalizeItem,
  normalizeStatus,
  type ActivityActivateContext,
  type ActivityFeedSnapshot,
  type ActivityItem,
  type ActivityRow,
  type ActivitySource,
  type ActivitySourceStatus,
  type ActivitySurfaceActivateContext,
  type ActivitySurfaceState,
  type ActivityTone,
  type ActivityUrgency,
  type ReadableSource,
  type SidebarActivityHubV1,
} from './protocol.js'

const URGENCY_RANK: Record<ActivityUrgency, number> = { attention: 4, warning: 3, active: 2, info: 1 }

// When a built-in sub-plugin is active, suspend any older standalone collector for the same feed
// (including its composer takeover). If the built-in row is disabled, the standalone copy keeps working.
const LEGACY_SUPERSEDED_BY: Readonly<Record<string, readonly string[]>> = {
  'dsh-approval-inbox': ['dsh-activity-hub.approval'],
  'dsh-approval-inbox.approval': ['dsh-activity-hub.approval'],
  'dsh-question-inbox': ['dsh-activity-hub.question'],
  'dsh-background-jobs-sidebar': ['dsh-activity-hub.background-jobs'],
}

export type HubRow = ActivityRow

/** The surface that hosts a source's overlay: the sidebar footer (with its rail popover) or the dialog. */
export type OverlayOwner = 'footer' | 'dialog'

export interface HubStatusNotice {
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
  readonly attentionRevision: number
  readonly autoExpandSuppressed: boolean
  readonly overlayOwner: OverlayOwner
}

export function listState(view: HubProjection) {
  const empty = !view.rows.length && !view.statuses.length && !view.incomplete
  const count = view.incomplete && !view.total ? undefined : view.total
  return { empty, count }
}

export function footerState(view: HubProjection, wide: boolean, hideWhenEmpty: boolean) {
  const { empty, count } = listState(view)
  // A disconnected feed can only be refreshed by opening the rail popover.
  const hidden = hideWhenEmpty && empty && !view.keepMounted && (wide || !view.hasLazySource)
  return { empty, hidden, count }
}

interface RegisteredSource {
  readonly source: ActivitySource
  readonly order: number
  readonly suppressedBy: readonly string[]
  enabled: boolean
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
  setDialogOpen(open: boolean): void
  activate(sourceId: string, itemId: string, context: ActivityActivateContext, expected?: ActivityItem, owner?: OverlayOwner): void
  contextMenu(sourceId: string, itemId: string, context: ActivityActivateContext, expected: ActivityItem, owner?: OverlayOwner): boolean
  runFocusFallback(): boolean
  dispose(): void
}

function normalizeItems(raw: unknown): ActivityItem[] {
  if (!Array.isArray(raw) || !raw.length) return []
  const items = new Map<string, ActivityItem>()
  for (const candidate of raw) {
    const item = normalizeItem(candidate)
    if (item && !items.has(item.id)) items.set(item.id, item)
  }
  return [...items.values()]
}

/** normalizeItem fills the same scalar fields on every row, including absent optional values. */
function sameItems(previous: readonly ActivityItem[], next: readonly ActivityItem[]): boolean {
  return previous.length === next.length && next.every((item, index) => {
    const before = previous[index]
    return (Object.keys(item) as (keyof ActivityItem)[]).every(key => item[key] === before[key])
  })
}

function compareRows(a: HubRow, b: HubRow): number {
  const time = a.item.timestamp - b.item.timestamp
  return URGENCY_RANK[b.item.urgency] - URGENCY_RANK[a.item.urgency]
    || (a.item.urgency === 'attention' ? time : -time)
    || a.sourceOrder - b.sourceOrder
    || a.key.localeCompare(b.key)
}

function project(
  entries: Iterable<RegisteredSource>,
  previous?: HubProjection,
  handoff = false,
  autoExpandSuppressed = false,
  overlayOwner: OverlayOwner = 'footer',
): HubProjection {
  const rows: HubRow[] = []
  const receipts: HubRow[] = []
  const statuses: HubStatusNotice[] = []
  const overlays: HubOverlayEntry[] = []
  let keepMounted = false
  let hasLazySource = false
  let incomplete = false

  // Stable sort preserves registration order for equally weighted notices and overlays.
  for (const entry of [...entries].sort((a, b) => a.order - b.order)) {
    if (!entry.enabled) continue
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
  const tone = defaultToneFor(rows[0]?.item.urgency ?? 'info')
  const attentionKeys = rows.filter(row => row.item.urgency === 'attention').map(row => row.key)
  // A legacy source and its successors use different row IDs for the same waiting requests.
  // Changing owners alone should not undo a manual collapse.
  const before = new Set(previous?.attentionKeys)
  const newAttention = handoff ? attentionKeys.length > before.size : attentionKeys.some(key => !before.has(key))
  const attentionRevision = (previous?.attentionRevision ?? 0) + Number(newAttention)

  // Count all items before putting receipts back at their previous positions.
  const total = rows.length
  if (receipts.length) {
    const positions = new Map(previous?.rows.map((row, index) => [row.key, index]))
    const position = (row: HubRow) => positions.get(row.key) ?? 0
    receipts.sort((a, b) => position(a) - position(b))
    for (const receipt of receipts) rows.splice(position(receipt), 0, receipt)
  }
  return {
    rows, total, tone, attentionKeys, attentionRevision, keepMounted, statuses, overlays, hasLazySource, incomplete,
    autoExpandSuppressed, overlayOwner,
  }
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

/** Sample after subscribing. Only a change within a live subscription triggers a rebuild. */
function watch<T>(source: ReadableSource<T>, update: (value: T | undefined) => boolean, notify: () => void) {
  let active = false
  const read = () => {
    try { return update(source.getSnapshot()) } catch { return update(undefined) }
  }
  let stop: () => void
  try {
    stop = source.subscribe(() => {
      if (active && read()) notify()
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
  const retired: RegisteredSource[] = []
  const autoExpandSuppressors = new Set<symbol>()
  let focusFallback: (() => void) | undefined
  let disposed = false
  let changingSources = false
  let changed = false
  let overlayOwner: OverlayOwner = 'footer'
  let surface: ActivitySurfaceState = { wide: false, popoverOpen: false, dialogOpen: false, listVisible: false }
  let projection = project([])
  let feedSnapshot: ActivityFeedSnapshot = {
    rows: projection.rows,
    attentionKeys: projection.attentionKeys,
    attentionRevision: projection.attentionRevision,
  }
  const views = observable(() => projection)
  const feeds = observable(() => feedSnapshot)
  const surfaces = observable(() => surface)

  function rebuild(handoff = false) {
    if (disposed || changingSources) return
    projection = project(sources.values(), projection, handoff, autoExpandSuppressors.size > 0, overlayOwner)
    // Status and overlay changes alone leave the public feed unchanged. Each registration
    // or reattachment gets fresh item identities even if its labels match.
    const { rows, attentionKeys, attentionRevision } = projection
    const feedChanged = attentionRevision !== feedSnapshot.attentionRevision
      || rows.length !== feedSnapshot.rows.length
      || rows.some((row, index) => row.item !== feedSnapshot.rows[index].item)
    if (feedChanged) feedSnapshot = { rows, attentionKeys, attentionRevision }
    views.notify()
    if (feedChanged) feeds.notify()
  }

  function attachFeed(entry: RegisteredSource) {
    if (entry.stopFeed) return
    const { items, status } = entry.source
    const stopItems = watch(items, value => {
      const next = normalizeItems(value)
      // dispatch checks the published object by identity. Keep that exact object on a no-op.
      if (sameItems(entry.items, next)) return false
      entry.items = next
      return true
    }, rebuild)
    const stopStatus = status && watch(status, value => {
      const next = normalizeStatus(value)
      if (entry.status?.phase === next?.phase && entry.status?.message === next?.message) return false
      entry.status = next
      return true
    }, rebuild)
    entry.stopFeed = () => {
      stopItems?.()
      stopStatus?.()
      entry.items = []
      entry.status = undefined
      entry.stopFeed = undefined
    }
  }

  function suspend(entry: RegisteredSource) {
    entry.enabled = false
    entry.stopFeed?.()
    entry.stopKeepMounted?.()
    entry.stopKeepMounted = undefined
    entry.keepMounted = false
  }

  // Decide from the complete registry, independent of registration order or the current item count.
  // Stop the outgoing subscriptions before sampling a successor. Publish just one resulting view.
  function replace(id: string, next?: RegisteredSource) {
    if (disposed) return
    const previous = sources.get(id)
    if (previous) retired.push(previous)
    if (next) sources.set(id, next)
    else sources.delete(id)
    changed = true
    if (changingSources) return
    changingSources = true
    let handoff = false
    try {
      // Subscription callbacks can synchronously register or dispose another source.
      while (changed) {
        changed = false
        for (const entry of retired.splice(0)) suspend(entry)
        const starting: RegisteredSource[] = []
        for (const entry of sources.values()) {
          const suppressed = entry.suppressedBy.some(key => sources.has(key))
          if (entry !== next && entry.enabled === suppressed) handoff = true
          if (entry.enabled && suppressed) suspend(entry)
          if (!entry.enabled && !suppressed) starting.push(entry)
        }
        for (const entry of starting) {
          if (changed || disposed) break
          entry.enabled = true
          const { keepMounted, subscribeWhen } = entry.source
          if (keepMounted) {
            entry.stopKeepMounted = watch(keepMounted, value => {
              const next = value === true
              if (entry.keepMounted === next) return false
              entry.keepMounted = next
              return true
            }, rebuild)
          }
          if (subscribeWhen !== 'surface-visible' || surface.listVisible) attachFeed(entry)
          if (disposed) suspend(entry)
        }
      }
    } finally {
      changingSources = false
    }
    rebuild(handoff)
  }

  function updateSurface(wide: boolean, popoverOpen: boolean, dialogOpen: boolean) {
    if (disposed || (surface.wide === wide && surface.popoverOpen === popoverOpen && surface.dialogOpen === dialogOpen)) return
    const wasVisible = surface.listVisible
    surface = { wide, popoverOpen, dialogOpen, listVisible: wide || popoverOpen || dialogOpen }
    // A closed dialog leaves any overlay it still hosts to the sidebar surfaces, which stay mounted.
    const handedOff = !dialogOpen && overlayOwner === 'dialog'
    if (handedOff) overlayOwner = 'footer'
    if (wasVisible === surface.listVisible) {
      surfaces.notify()
      if (handedOff) rebuild()
      return
    }
    // Sample after collectors start loading. Detach before they clear cached data on close.
    if (surface.listVisible) surfaces.notify()
    for (const entry of sources.values()) {
      if (!entry.enabled || entry.source.subscribeWhen !== 'surface-visible') continue
      if (surface.listVisible) attachFeed(entry)
      else entry.stopFeed?.()
    }
    if (!surface.listVisible) surfaces.notify()
    rebuild()
  }

  function register(source: ActivitySource, suppressedBy: readonly string[]) {
    if (disposed || typeof source?.id !== 'string' || !source.id.trim() || !isHostObservable(source.items)
      || (source.status !== undefined && !isHostObservable(source.status))
      || (source.keepMounted !== undefined && !isHostObservable(source.keepMounted))
      || !Array.isArray(suppressedBy) || suppressedBy.some(id => typeof id !== 'string' || !id.trim() || id === source.id)) return () => {}
    const effectiveSuppressedBy = [...new Set([...suppressedBy, ...(LEGACY_SUPERSEDED_BY[source.id] ?? [])])]
    const entry: RegisteredSource = {
      source, suppressedBy: effectiveSuppressedBy, enabled: false,
      order: typeof source.order === 'number' && Number.isFinite(source.order) ? source.order : 100,
      items: [], keepMounted: false,
    }
    replace(source.id, entry)
    return () => { if (sources.get(source.id) === entry) replace(source.id) }
  }

  function dispatch(action: 'onActivate' | 'onContextMenu', sourceId: string, itemId: string,
    context: ActivityActivateContext, expected?: ActivityItem, fallback?: () => void, owner: OverlayOwner = 'footer'): boolean {
    const entry = sources.get(sourceId)
    if (disposed || changingSources || !entry?.enabled || !entry.items.some(item => item.id === itemId
      && item.interactive && (!expected || item === expected))) return false
    if (action === 'onActivate') focusFallback = fallback
    const handler = entry.source[action]
    if (typeof handler !== 'function') return false
    // The surface that opens an overlay hosts it, so the other surface must not render a second copy.
    const owned = owner !== overlayOwner
    if (owned) overlayOwner = owner
    try {
      // A dialog keeps its own context menu in place; only leaving the list closes it.
      const surfaceContext = action === 'onContextMenu' && owner === 'dialog' ? { ...context, closePopover: () => {} } : context
      Promise.resolve(handler.call(entry.source, itemId, surfaceContext)).catch(() => {})
    } catch { /* Isolate collector errors. */ }
    if (owned) rebuild()
    return true
  }

  function runFocusFallback(): boolean {
    const fn = focusFallback
    focusFallback = undefined
    if (!fn) return false
    try { fn() } catch { /* Isolate external surface focus errors. */ }
    return true
  }

  function activateFromSurface(
    sourceId: string,
    itemId: string,
    context: ActivitySurfaceActivateContext,
    expected?: ActivityItem,
  ): void {
    if (!context?.rowElement || !context.event) return
    const fallback = typeof context.focusFallback === 'function' ? context.focusFallback : undefined
    const closePopover = typeof context.closePopover === 'function' ? context.closePopover : () => {}
    dispatch('onActivate', sourceId, itemId, {
      rowElement: context.rowElement,
      event: context.event,
      surface: context.surface === 'sidebar' || context.surface === 'popover' ? context.surface : 'overlay',
      closePopover,
      focusHeading: () => { runFocusFallback() },
    }, expected, fallback)
  }

  function suppressAutoExpand(): () => void {
    if (disposed) return () => {}
    const token = Symbol('suppressAutoExpand')
    autoExpandSuppressors.add(token)
    if (autoExpandSuppressors.size === 1) rebuild()
    return () => {
      if (autoExpandSuppressors.delete(token) && autoExpandSuppressors.size === 0) rebuild()
    }
  }

  const api: SidebarActivityHubV1 = {
    version: 1,
    surface: surfaces.source,
    registerSource: source => register(source, []),
    registerConditionalSource: register,
    feed: feeds.source,
    activate: activateFromSurface,
    suppressAutoExpand,
  }

  return {
    api,
    projection: views.source,
    setWide: wide => updateSurface(wide, !wide && surface.popoverOpen, surface.dialogOpen),
    setPopoverOpen: open => updateSurface(surface.wide, open, surface.dialogOpen),
    setDialogOpen: open => updateSurface(surface.wide, surface.popoverOpen, open),
    activate: (sourceId, itemId, context, expected, owner) => dispatch('onActivate', sourceId, itemId, context, expected, undefined, owner),
    contextMenu: (sourceId, itemId, context, expected, owner) => dispatch('onContextMenu', sourceId, itemId, context, expected, undefined, owner),
    runFocusFallback,
    dispose() {
      disposed = true
      focusFallback = undefined
      overlayOwner = 'footer'
      autoExpandSuppressors.clear()
      for (const entry of sources.values()) suspend(entry)
      sources.clear()
      projection = project([])
      feedSnapshot = { rows: [], attentionKeys: [], attentionRevision: 0 }
      views.clear()
      feeds.clear()
      surfaces.clear()
    },
  }
}
