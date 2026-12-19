import type { ReactNode } from 'react'

export const ACTIVITY_HUB_SERVICE = 'sidebarActivityHub' as const

/** Structural observable snapshot contract (compatible with DSH HostObservable). */
export interface ReadableSource<T> {
  getSnapshot(): T
  subscribe(listener: () => void): () => void
}

export type ActivityUrgency = 'attention' | 'warning' | 'active' | 'info'
export type ActivityTone = 'warn' | 'brand' | 'business' | 'success' | 'error' | 'neutral'
export type ActivityReceipt = 'success' | 'error'
export type ActivitySubscribePolicy = 'always' | 'surface-visible'

export interface ActivityItem {
  readonly id: string
  readonly title: string
  readonly kindLabel: string
  readonly subtitle?: string
  readonly meta?: string
  readonly urgency: ActivityUrgency
  readonly tone?: ActivityTone
  readonly timestamp: number
  readonly interactive?: boolean
  readonly active?: boolean
  /** Informational navigation rows are visible but do not count as live work. */
  readonly navigation?: boolean
  /** Current page, independent of an expanded review dialog. */
  readonly current?: boolean
  readonly receipt?: ActivityReceipt
  readonly tooltip?: string
  readonly ariaHasPopup?: 'dialog' | 'menu'
  readonly sessionId?: string
}

export interface ActivityRow {
  readonly key: string
  readonly sourceId: string
  readonly sourceOrder: number
  readonly item: ActivityItem
}

export interface ActivityFeedSnapshot {
  readonly rows: readonly ActivityRow[]
  readonly attentionKeys: readonly string[]
  readonly attentionRevision: number
}

export interface ActivitySourceStatus {
  readonly phase: 'ready' | 'loading' | 'unavailable'
  readonly message?: string
}

export interface ActivitySurfaceState {
  readonly wide: boolean
  readonly popoverOpen: boolean
  readonly listVisible: boolean
}

export interface ActivityActivateContext {
  readonly rowElement: HTMLButtonElement
  readonly event: MouseEvent
  readonly surface: 'sidebar' | 'popover' | 'overlay'
  readonly closePopover: () => void
  readonly focusHeading: () => void
}

export interface ActivitySurfaceActivateContext {
  readonly rowElement: HTMLButtonElement
  readonly event: MouseEvent
  readonly surface: 'sidebar' | 'popover' | 'overlay'
  readonly closePopover?: () => void
  readonly focusFallback?: () => void
}

export interface ActivityOverlayContext {
  readonly wide: boolean
  readonly closePopover: () => void
  readonly focusHeading: () => void
}

export interface ActivitySource {
  readonly id: string
  readonly order?: number
  readonly subscribeWhen?: ActivitySubscribePolicy
  readonly items: ReadableSource<readonly ActivityItem[]>
  readonly status?: ReadableSource<ActivitySourceStatus>
  readonly keepMounted?: ReadableSource<boolean>
  readonly onActivate?: (itemId: string, context: ActivityActivateContext) => void
  readonly onContextMenu?: (itemId: string, context: ActivityActivateContext) => void
  readonly renderHeaderAction?: (context: ActivityOverlayContext) => ReactNode
  readonly renderOverlay?: (context: ActivityOverlayContext) => ReactNode
}

export interface SidebarActivityHubV1 {
  readonly version: 1
  readonly supportsNavigation?: true
  readonly surface: ReadableSource<ActivitySurfaceState>
  registerSource(source: ActivitySource): () => void
  /** Optional on older v1 hosts. Suspend while any named registration exists, even if its feed is empty. */
  registerConditionalSource?(source: ActivitySource, suppressedBy: readonly string[]): () => void
  /** Optional on older v1 hosts. Read-only projection of unified sorted rows and attention keys. */
  readonly feed?: ReadableSource<ActivityFeedSnapshot>
  /** Optional on older v1 hosts. Delegate activation from an external presentation surface. */
  activate?(sourceId: string, itemId: string, context: ActivitySurfaceActivateContext, expected?: ActivityItem): void
  /** Optional on older v1 hosts. Reference-counted suppressor for sidebar auto-expand on attention items. */
  suppressAutoExpand?(): () => void
}

const URGENCIES = new Set<string>(['attention', 'warning', 'active', 'info'])
const TONES = new Set<string>(['warn', 'brand', 'business', 'success', 'error', 'neutral'])
const RECEIPTS = new Set<string>(['success', 'error'])
const PHASES = new Set<string>(['ready', 'loading', 'unavailable'])

export function isHostObservable<T>(value: unknown): value is ReadableSource<T> {
  return typeof value === 'object' && value !== null
    && 'getSnapshot' in value && typeof value.getSnapshot === 'function'
    && 'subscribe' in value && typeof value.subscribe === 'function'
}

export function isActivityHubV1(value: unknown): value is SidebarActivityHubV1 {
  return typeof value === 'object' && value !== null
    && 'version' in value && value.version === 1
    && 'registerSource' in value && typeof value.registerSource === 'function'
    && 'surface' in value && isHostObservable(value.surface)
}

export function defaultToneFor(urgency: ActivityUrgency, receipt?: ActivityReceipt): ActivityTone {
  if (receipt) return receipt
  if (urgency === 'attention' || urgency === 'warning') return 'warn'
  if (urgency === 'active') return 'business'
  return 'neutral'
}

export function normalizeItem(raw: unknown): ActivityItem | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined
  const record = raw as Record<string, unknown>
  if (typeof record.id !== 'string' || record.id === '') return undefined
  if (typeof record.title !== 'string' || record.title.trim() === '') return undefined
  if (typeof record.kindLabel !== 'string' || record.kindLabel.trim() === '') return undefined
  if (typeof record.urgency !== 'string' || !URGENCIES.has(record.urgency)) return undefined
  const timestamp = typeof record.timestamp === 'number' && Number.isFinite(record.timestamp) ? record.timestamp : 0
  const urgency = record.urgency as ActivityUrgency
  const receipt = typeof record.receipt === 'string' && RECEIPTS.has(record.receipt)
    ? record.receipt as ActivityReceipt
    : undefined
  const tone = typeof record.tone === 'string' && TONES.has(record.tone)
    ? record.tone as ActivityTone
    : defaultToneFor(urgency, receipt)
  const ariaHasPopup = record.ariaHasPopup === 'dialog' || record.ariaHasPopup === 'menu'
    ? record.ariaHasPopup
    : undefined
  return {
    id: record.id,
    title: record.title,
    kindLabel: record.kindLabel,
    subtitle: typeof record.subtitle === 'string' && record.subtitle !== '' ? record.subtitle : undefined,
    meta: typeof record.meta === 'string' && record.meta !== '' ? record.meta : undefined,
    urgency,
    tone,
    timestamp,
    interactive: record.interactive !== false && receipt === undefined,
    active: record.active === true,
    navigation: urgency === 'info' && record.navigation === true,
    current: record.current === true,
    receipt,
    tooltip: typeof record.tooltip === 'string' && record.tooltip !== '' ? record.tooltip : undefined,
    ariaHasPopup,
    sessionId: typeof record.sessionId === 'string' && record.sessionId.trim() !== '' ? record.sessionId : undefined,
  }
}

export function normalizeStatus(raw: unknown): ActivitySourceStatus | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined
  const record = raw as Record<string, unknown>
  if (typeof record.phase !== 'string' || !PHASES.has(record.phase)) return undefined
  return {
    phase: record.phase as ActivitySourceStatus['phase'],
    message: typeof record.message === 'string' && record.message.trim() !== '' ? record.message : undefined,
  }
}
