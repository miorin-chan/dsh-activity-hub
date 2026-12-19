import type { ReactNode } from 'react'
import {
  isHostObservable,
  normalizeItem,
  normalizeStatus,
  type ActivityActivateContext,
  type ActivityItem,
  type ActivityOverlayContext,
  type ActivitySource,
  type ActivitySourceStatus,
  type ActivitySurfaceState,
  type ActivityTone,
  type ActivityUrgency,
  type ReadableSource,
  type SidebarActivityHubV1,
} from './protocol.js'

const URGENCY_RANK: Record<ActivityUrgency, number> = {
  attention: 4,
  warning: 3,
  active: 2,
  info: 1,
}

export interface HubRow {
  readonly key: string
  readonly sourceId: string
  readonly sourceOrder: number
  readonly item: ActivityItem
}

export interface HubStatusNotice {
  readonly sourceId: string
  readonly phase: 'loading' | 'unavailable'
  readonly message: string
}

export interface HubOverlayEntry {
  readonly sourceId: string
  readonly renderOverlay: (context: ActivityOverlayContext) => ReactNode
}

export interface HubProjection {
  readonly rows: readonly HubRow[]
  readonly total: number
  readonly attentionCount: number
  readonly warningCount: number
  readonly activeCount: number
  readonly tone: ActivityTone
  readonly keepMounted: boolean
  readonly statuses: readonly HubStatusNotice[]
  readonly overlays: readonly HubOverlayEntry[]
  readonly attentionKeys: readonly string[]
}

interface RegisteredSource {
  readonly source: ActivitySource
  readonly order: number
  readonly sequence: number
  readonly subscribeWhen: 'always' | 'surface-visible'
  items: readonly ActivityItem[]
  status?: ActivitySourceStatus
  keepMounted: boolean
  unsubItems?: () => void
  unsubStatus?: () => void
  unsubKeepMounted?: () => void
}

const EMPTY_PROJECTION: HubProjection = {
  rows: [],
  total: 0,
  attentionCount: 0,
  warningCount: 0,
  activeCount: 0,
  tone: 'neutral',
  keepMounted: false,
  statuses: [],
  overlays: [],
  attentionKeys: [],
}

export interface ActivityHubController {
  readonly api: SidebarActivityHubV1
  readonly projection: ReadableSource<HubProjection>
  setWide(wide: boolean): void
  setPopoverOpen(open: boolean): void
  activate(sourceId: string, itemId: string, context: ActivityActivateContext): void
  dispose(): void
}

export function createActivityHub(): ActivityHubController {
  let disposed = false
  let sequence = 0
  let surface: ActivitySurfaceState = { wide: false, popoverOpen: false, listVisible: false }
  let projection: HubProjection = EMPTY_PROJECTION

  const sources = new Map<string, RegisteredSource>()
  const orderMemory = new Map<string, number>()
  const projectionListeners = new Set<() => void>()
  const surfaceListeners = new Set<() => void>()

  const notifyProjection = (): void => {
    for (const listener of projectionListeners) {
      try {
        listener()
      } catch {
        // Isolate subscriber errors so other surfaces keep updating.
      }
    }
  }

  const notifySurface = (): void => {
    for (const listener of surfaceListeners) {
      try {
        listener()
      } catch {
        // Isolate collector surface listener errors.
      }
    }
  }

  const safeReadItems = (source: ActivitySource): readonly ActivityItem[] => {
    try {
      const raw = source.items.getSnapshot()
      if (!Array.isArray(raw)) return []
      const seen = new Set<string>()
      const valid: ActivityItem[] = []
      for (const candidate of raw) {
        const item = normalizeItem(candidate)
        if (!item || seen.has(item.id)) continue
        seen.add(item.id)
        valid.push(item)
      }
      return valid
    } catch {
      return []
    }
  }

  const safeReadStatus = (source: ActivitySource): ActivitySourceStatus | undefined => {
    if (!source.status) return undefined
    try {
      return normalizeStatus(source.status.getSnapshot())
    } catch {
      return undefined
    }
  }

  const safeReadKeepMounted = (source: ActivitySource): boolean => {
    if (!source.keepMounted) return false
    try {
      return source.keepMounted.getSnapshot() === true
    } catch {
      return false
    }
  }

  const rebuild = (): void => {
    if (disposed) return

    const normal: HubRow[] = []
    const receipts: HubRow[] = []
    const statuses: HubStatusNotice[] = []
    const overlays: HubOverlayEntry[] = []
    let keepMounted = false

    const orderedEntries = [...sources.values()].sort((a, b) => a.order - b.order || a.sequence - b.sequence)
    for (const entry of orderedEntries) {
      if (entry.keepMounted) keepMounted = true
      if (entry.source.renderOverlay) {
        overlays.push({ sourceId: entry.source.id, renderOverlay: entry.source.renderOverlay })
      }
      if (entry.status && entry.status.phase !== 'ready' && entry.status.message) {
        statuses.push({
          sourceId: entry.source.id,
          phase: entry.status.phase,
          message: entry.status.message,
        })
      }
      for (const item of entry.items) {
        const row: HubRow = {
          key: `${entry.source.id}:${item.id}`,
          sourceId: entry.source.id,
          sourceOrder: entry.order,
          item,
        }
        if (item.receipt !== undefined) receipts.push(row)
        else normal.push(row)
      }
    }

    normal.sort((a, b) => {
      const rankDiff = URGENCY_RANK[b.item.urgency] - URGENCY_RANK[a.item.urgency]
      if (rankDiff !== 0) return rankDiff
      if (a.item.urgency === 'attention') {
        const timeDiff = a.item.timestamp - b.item.timestamp
        if (timeDiff !== 0) return timeDiff
      } else {
        const timeDiff = b.item.timestamp - a.item.timestamp
        if (timeDiff !== 0) return timeDiff
      }
      if (a.sourceOrder !== b.sourceOrder) return a.sourceOrder - b.sourceOrder
      return a.key.localeCompare(b.key)
    })

    // Pin receipt rows near their previous slot so settled rows never jump while fading out.
    const rows = [...normal]
    const orderedReceipts = [...receipts].sort((a, b) => (orderMemory.get(a.key) ?? 0) - (orderMemory.get(b.key) ?? 0))
    for (const receiptRow of orderedReceipts) {
      const remembered = orderMemory.get(receiptRow.key)
      const insertAt = remembered === undefined ? 0 : Math.min(remembered, rows.length)
      rows.splice(insertAt, 0, receiptRow)
    }

    const nextKeys = new Set<string>()
    rows.forEach((row, index) => {
      orderMemory.set(row.key, index)
      nextKeys.add(row.key)
    })
    for (const known of [...orderMemory.keys()]) {
      if (!nextKeys.has(known)) orderMemory.delete(known)
    }

    let attentionCount = 0
    let warningCount = 0
    let activeCount = 0
    const attentionKeys: string[] = []
    for (const row of normal) {
      if (row.item.urgency === 'attention') {
        attentionCount += 1
        attentionKeys.push(row.key)
      } else if (row.item.urgency === 'warning') {
        warningCount += 1
      } else if (row.item.urgency === 'active') {
        activeCount += 1
      }
    }

    const tone: ActivityTone = (attentionCount > 0 || warningCount > 0)
      ? 'warn'
      : activeCount > 0
        ? 'business'
        : 'neutral'

    projection = {
      rows,
      total: normal.length,
      attentionCount,
      warningCount,
      activeCount,
      tone,
      keepMounted,
      statuses,
      overlays,
      attentionKeys,
    }
    notifyProjection()
  }

  const detachFeed = (entry: RegisteredSource): void => {
    try { entry.unsubItems?.() } catch { /* ignore teardown failure */ }
    try { entry.unsubStatus?.() } catch { /* ignore teardown failure */ }
    entry.unsubItems = undefined
    entry.unsubStatus = undefined
    entry.items = []
    entry.status = undefined
  }

  const attachFeed = (entry: RegisteredSource): void => {
    if (entry.unsubItems !== undefined) return
    entry.items = safeReadItems(entry.source)
    entry.status = safeReadStatus(entry.source)
    try {
      entry.unsubItems = entry.source.items.subscribe(() => {
        if (disposed || sources.get(entry.source.id) !== entry) return
        entry.items = safeReadItems(entry.source)
        rebuild()
      })
    } catch {
      entry.items = []
    }
    if (entry.source.status) {
      try {
        entry.unsubStatus = entry.source.status.subscribe(() => {
          if (disposed || sources.get(entry.source.id) !== entry) return
          entry.status = safeReadStatus(entry.source)
          rebuild()
        })
      } catch {
        entry.status = undefined
      }
    }
  }

  const syncFeedVisibility = (entry: RegisteredSource): void => {
    const shouldAttach = entry.subscribeWhen === 'always' || surface.listVisible
    if (shouldAttach) attachFeed(entry)
    else detachFeed(entry)
  }

  const detachEntry = (entry: RegisteredSource): void => {
    detachFeed(entry)
    try { entry.unsubKeepMounted?.() } catch { /* ignore teardown failure */ }
    entry.unsubKeepMounted = undefined
    entry.keepMounted = false
  }

  const updateSurface = (nextWide: boolean, nextPopoverOpen: boolean): void => {
    if (disposed) return
    const nextListVisible = nextWide || nextPopoverOpen
    if (
      surface.wide === nextWide
      && surface.popoverOpen === nextPopoverOpen
      && surface.listVisible === nextListVisible
    ) {
      return
    }
    const visibilityChanged = surface.listVisible !== nextListVisible
    surface = { wide: nextWide, popoverOpen: nextPopoverOpen, listVisible: nextListVisible }
    notifySurface()
    if (visibilityChanged) {
      for (const entry of sources.values()) {
        if (entry.subscribeWhen === 'surface-visible') syncFeedVisibility(entry)
      }
      rebuild()
    }
  }

  const surfaceObservable: ReadableSource<ActivitySurfaceState> = {
    getSnapshot: () => surface,
    subscribe(listener) {
      surfaceListeners.add(listener)
      return () => { surfaceListeners.delete(listener) }
    },
  }

  const api: SidebarActivityHubV1 = {
    version: 1,
    surface: surfaceObservable,
    registerSource(source) {
      if (disposed) return () => {}
      if (!source || typeof source.id !== 'string' || source.id.trim() === '' || !isHostObservable(source.items)) {
        return () => {}
      }
      if (source.status !== undefined && !isHostObservable(source.status)) return () => {}
      if (source.keepMounted !== undefined && !isHostObservable(source.keepMounted)) return () => {}

      const existing = sources.get(source.id)
      if (existing) {
        detachEntry(existing)
        sources.delete(source.id)
      }

      const entry: RegisteredSource = {
        source,
        order: typeof source.order === 'number' && Number.isFinite(source.order) ? source.order : 100,
        sequence: ++sequence,
        subscribeWhen: source.subscribeWhen === 'surface-visible' ? 'surface-visible' : 'always',
        items: [],
        keepMounted: safeReadKeepMounted(source),
      }
      sources.set(source.id, entry)

      if (source.keepMounted) {
        try {
          entry.unsubKeepMounted = source.keepMounted.subscribe(() => {
            if (disposed || sources.get(source.id) !== entry) return
            entry.keepMounted = safeReadKeepMounted(source)
            rebuild()
          })
        } catch {
          entry.keepMounted = false
        }
      }

      syncFeedVisibility(entry)
      rebuild()

      let active = true
      return () => {
        if (!active) return
        active = false
        if (sources.get(source.id) === entry) {
          detachEntry(entry)
          sources.delete(source.id)
          rebuild()
        }
      }
    },
  }

  const projectionObservable: ReadableSource<HubProjection> = {
    getSnapshot: () => projection,
    subscribe(listener) {
      projectionListeners.add(listener)
      return () => { projectionListeners.delete(listener) }
    },
  }

  return {
    api,
    projection: projectionObservable,
    setWide: wide => updateSurface(wide, wide ? false : surface.popoverOpen),
    setPopoverOpen: open => updateSurface(surface.wide, open),
    activate(sourceId, itemId, context) {
      if (disposed) return
      const entry = sources.get(sourceId)
      if (!entry?.source.onActivate) return
      try {
        entry.source.onActivate(itemId, context)
      } catch {
        // Isolate collector click errors from the hub container.
      }
    },
    dispose() {
      if (disposed) return
      disposed = true
      for (const entry of sources.values()) detachEntry(entry)
      sources.clear()
      orderMemory.clear()
      projection = EMPTY_PROJECTION
      projectionListeners.clear()
      surfaceListeners.clear()
    },
  }
}
