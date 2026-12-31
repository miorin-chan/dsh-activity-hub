import { Component, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { CSSProperties, ReactElement, RefObject } from 'react'
import { createPortal } from '@miorin/dsh-client-micro-ui/portal'
import { IconLayersOutlineMedium, IconTriangleRightFillRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { OverlayHandle } from '@miorin/dsh-global-overlay'
import { observeSidebarFooterSpace, useBlankHeaderAnchor, useSidebarCollapsed } from '@miorin/dsh-sidebar-anchors'
import { footerState, type ActivityHubController, type HubRow, type HubStatusNotice, type OverlayOwner } from './hub.js'
import type { NS } from './locale.js'
import { AnimatedList, usePresenceMotion, type PresenceResult } from './motion.js'
import { PILL_EXIT_MS, SECTION_EXIT_MS, STATUS_EXIT_MS } from './motion-state.js'
import type { PreferencesStore } from './preferences.js'
import type { ActivityActivateContext, ActivityOverlayContext, ActivityTone } from './protocol.js'
import { HEADER_PILL_STYLES, STYLES } from './styles.js'

type Common = PropsLocale<typeof NS> & { hub: ActivityHubController }
export const HEADER_ORDER = -80

const LIST_LIMIT_PROP = '--dsh-activity-hub-list-limit'

/** One list surface's identity: the wide sidebar, its rail popover, or the dialog. */
export interface ActivitySurfaceContext extends ActivityOverlayContext {
  readonly surface: ActivityActivateContext['surface']
  readonly owner: OverlayOwner
}

export class SourceBoundary extends Component<{ children: ReactElement }, { crashed: boolean, renderer: ReactElement['type'] }> {
  state = { crashed: false, renderer: this.props.children.type }
  static getDerivedStateFromProps({ children }: { children: ReactElement }, state: SourceBoundary['state']) {
    return state.renderer === children.type ? null : { crashed: false, renderer: children.type }
  }
  static getDerivedStateFromError() { return { crashed: true } }
  render() { return this.state.crashed ? null : this.props.children }
}

interface PillSnapshot {
  readonly total: number
  readonly tone: ActivityTone
}

function useHeaderPillPresence(hub: ActivityHubController, active: boolean) {
  const projection = useSyncExternalStore(hub.projection.subscribe, hub.projection.getSnapshot)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const presence = usePresenceMotion<PillSnapshot>(buttonRef, {
    visible: active && (projection.total > 0 || projection.statuses.length > 0),
    enabled: active,
    resetKey: String(active),
    snapshot: { total: projection.total, tone: projection.tone },
    exitDurationMs: PILL_EXIT_MS,
    transitionProperty: 'opacity',
  })
  return { buttonRef, presence }
}

function ActivityHeaderButton({ hub, dialog, t, buttonRef, presence }: Common & {
  dialog: OverlayHandle
  buttonRef: RefObject<HTMLButtonElement | null>
  presence: PresenceResult<PillSnapshot>
}) {
  const dialogOpen = useSyncExternalStore(hub.api.surface.subscribe, () => hub.api.surface.getSnapshot().dialogOpen)
  const { total, tone } = presence.snapshot
  const label = t('heading')
  const count = total > 0 ? total : undefined
  const tooltip = count === undefined ? label : `${label} · ${t(count === 1 ? 'countOne' : 'countOther', { n: count })}`
  const exiting = presence.exiting
  return <>
    <style>{HEADER_PILL_STYLES}</style>
    <Tooltip label={tooltip} side="bottom" delayMs={500} disabled={dialogOpen || exiting} portal>
      <button
        ref={buttonRef}
        type="button"
        className="dah-header-pill"
        data-dsh-activity-hub-pill={exiting ? undefined : ''}
        data-atlas-landmark={exiting ? undefined : 'activity-hub'}
        data-tone={tone}
        data-open={(!exiting && dialogOpen) || undefined}
        data-motion={exiting ? 'exit' : undefined}
        disabled={exiting || undefined}
        inert={exiting || undefined}
        aria-hidden={exiting || undefined}
        tabIndex={exiting ? -1 : undefined}
        aria-label={exiting ? undefined : tooltip}
        aria-haspopup={exiting ? undefined : 'dialog'}
        aria-expanded={exiting ? undefined : dialogOpen}
        onTransitionEnd={presence.onTransitionEnd}
        onClick={exiting ? undefined : () => { dialog.toggle() }}
      >
        <IconLayersOutlineMedium size={14} />
        {count !== undefined && <span className="dah-header-count">{count}</span>}
      </button>
    </Tooltip>
  </>
}

/** Right-side collapsed-sidebar entry inside `conversation.session.header.utilities`. */
export function ActivityHeaderPill({ hub, dialog, t }: Common & { dialog: OverlayHandle }) {
  const probeRef = useRef<HTMLSpanElement>(null)
  const collapsed = useSidebarCollapsed(probeRef)
  const pill = useHeaderPillPresence(hub, collapsed)
  return <>
    <span ref={probeRef} hidden />
    {collapsed && pill.presence.mounted && <ActivityHeaderButton hub={hub} dialog={dialog} t={t} {...pill} />}
  </>
}

/** Blank Hero fallback anchored before `[data-conversation-header-corner]` when `header.utilities` is absent. */
export function ActivityBlankHeaderPill({ hub, dialog, t }: Common & { dialog: OverlayHandle }) {
  const pill = useHeaderPillPresence(hub, true)
  const target = useBlankHeaderAnchor(pill.presence.mounted, { order: HEADER_ORDER, attr: 'data-dsh-activity-hub-blank' })
  if (target === null || !pill.presence.mounted) return null
  return createPortal(<ActivityHeaderButton hub={hub} dialog={dialog} t={t} {...pill} />, target)
}

function RowContent({ row, hub, context, exiting = false }: {
  row: HubRow
  hub: ActivityHubController
  context: ActivitySurfaceContext
  exiting?: boolean
}) {
  const { item } = row
  const keyboardMenu = useRef(false)
  const rowContext = (rowElement: HTMLButtonElement, event: MouseEvent): ActivityActivateContext => ({
    rowElement, event,
    surface: context.surface,
    closePopover: context.closePopover,
    focusHeading: context.focusHeading,
  })
  const tooltip = item.tooltip ?? [`${item.title} (${item.kindLabel})`, item.subtitle, item.meta].filter(Boolean).join('\n')
  const inner = <>
    <span className="dah-dot" data-tone={item.tone} aria-hidden="true" />
    <span className="dah-body">
      <span className="dah-top">
        <bdi className="dah-row-title">{item.title}</bdi>
        <span className="dah-kind" data-tone={item.tone === 'brand' ? item.tone : undefined}>{item.kindLabel}</span>
      </span>
      {(item.subtitle || item.meta) && <span className="dah-sub">
        <bdi className="dah-source">{item.subtitle ?? ''}</bdi>
        {item.meta && <span className="dah-meta" role={!exiting && item.receipt ? 'status' : undefined}>{item.meta}</span>}
      </span>}
    </span>
  </>

  if (exiting || !item.interactive) {
    return <div
      className="dah-row"
      aria-current={!exiting && item.current ? 'page' : undefined}
      data-receipt={item.receipt}
      title={exiting ? undefined : tooltip}
    >{inner}</div>
  }

  return <button
    type="button"
    className="dah-row"
    aria-current={item.current ? 'page' : undefined}
    aria-haspopup={item.ariaHasPopup}
    aria-expanded={item.ariaHasPopup ? item.active === true : undefined}
    title={tooltip}
    onClick={event => {
      if (event.detail > 1) return
      hub.activate(row.sourceId, item.id, rowContext(event.currentTarget, event.nativeEvent), item, context.owner)
    }}
    onPointerDown={() => { keyboardMenu.current = false }}
    onContextMenu={event => {
      if (event.defaultPrevented) return
      // Some engines also send a native contextmenu after the keyboard shortcut.
      if (!keyboardMenu.current && !hub.contextMenu(row.sourceId, item.id,
        rowContext(event.currentTarget, event.nativeEvent), item, context.owner)) return
      keyboardMenu.current = false
      event.preventDefault()
      event.stopPropagation()
    }}
    onKeyDown={event => {
      if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229
        || event.ctrlKey || event.altKey || event.metaKey
        || !(event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))) return
      if (!event.repeat) {
        const button = event.currentTarget
        const Mouse = button.ownerDocument.defaultView?.MouseEvent ?? MouseEvent
        const menu = new Mouse('contextmenu', { shiftKey: event.shiftKey })
        keyboardMenu.current = hub.contextMenu(row.sourceId, item.id, rowContext(button, menu), item, context.owner)
      }
      if (!keyboardMenu.current) return
      event.preventDefault()
      event.stopPropagation()
    }}
  >{inner}</button>
}

const rowKey = (row: HubRow): string => row.key
const rowLiveProps = (row: HubRow): Record<string, string> => ({ 'data-hub-row-key': row.key, 'data-hub-source': row.sourceId })
const statusKey = (notice: HubStatusNotice): string => notice.sourceId

export function AnimatedRowList({ rows, hub, context, resetKey, ariaLabelledBy, animate = true, forceExiting = false }: {
  rows: readonly HubRow[]
  hub: ActivityHubController
  context: ActivitySurfaceContext
  resetKey: string
  ariaLabelledBy?: string
  animate?: boolean
  forceExiting?: boolean
}) {
  return <AnimatedList
    as="ul"
    className="dah-list"
    itemClassName="dah-item"
    items={rows}
    getKey={rowKey}
    resetKey={resetKey}
    ariaLabelledBy={ariaLabelledBy}
    animate={animate}
    forceExiting={forceExiting}
    liveItemProps={rowLiveProps}
    renderItem={(row, exiting) => <RowContent row={row} hub={hub} context={context} exiting={exiting} />}
  />
}

export function AnimatedStatusList({ statuses, resetKey, animate = true, forceExiting = false }: {
  statuses: readonly HubStatusNotice[]
  resetKey: string
  animate?: boolean
  forceExiting?: boolean
}) {
  return <AnimatedList
    as="div"
    className="dah-statuses"
    itemClassName="dah-status-item"
    items={statuses}
    getKey={statusKey}
    resetKey={resetKey}
    exitDurationMs={STATUS_EXIT_MS}
    role="status"
    animate={animate}
    forceExiting={forceExiting}
    renderItem={notice => <span className="dah-status-text">{notice.message}</span>}
  />
}

interface SectionSnapshot {
  readonly rows: readonly HubRow[]
  readonly statuses: readonly HubStatusNotice[]
  readonly count: number | undefined
  readonly tone: ActivityTone
  readonly empty: boolean
  readonly listExpanded: boolean
}

export function ActivityFooter({ hub, prefs, t, wide, initialExpanded, onExpandedChange }: Common & {
  prefs: PreferencesStore
  wide: boolean
  initialExpanded: boolean
  onExpandedChange: (expanded: boolean) => void
}) {
  const projection = useSyncExternalStore(hub.projection.subscribe, hub.projection.getSnapshot)
  const settings = useSyncExternalStore(prefs.local.subscribe, prefs.local.getSnapshot)
  const { autoExpandAttention } = useSyncExternalStore(prefs.profile.subscribe, prefs.profile.getSnapshot)
  const [expanded, setExpanded] = useState(initialExpanded)
  const [listClipped, setListClipped] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)
  const headingRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const seenAttentionRef = useRef(projection.attentionRevision)
  const headingId = useId()
  const paneId = useId()
  const popoverId = useId()

  // Keep surface width synchronized even while empty so surface-visible collectors stay awake.
  useLayoutEffect(() => {
    hub.setWide(wide)
    return () => hub.setWide(false)
  }, [hub, wide])

  const willAutoExpand = seenAttentionRef.current !== projection.attentionRevision
    && projection.attentionKeys.length > 0
    && autoExpandAttention
    && !projection.autoExpandSuppressed

  // Sync auto-expand state after a brand-new attention item arrives.
  useLayoutEffect(() => {
    if (seenAttentionRef.current === projection.attentionRevision) return
    seenAttentionRef.current = projection.attentionRevision
    if (projection.attentionKeys.length && autoExpandAttention && !projection.autoExpandSuppressed) {
      setExpanded(true)
      onExpandedChange(true)
    }
  }, [
    projection.attentionRevision,
    projection.attentionKeys.length,
    projection.autoExpandSuppressed,
    autoExpandAttention,
    onExpandedChange,
  ])

  const { empty, hidden: shouldHide, count } = footerState(projection, wide, settings.hideWhenEmpty)
  const listExpanded = (expanded || willAutoExpand) && !listClipped

  // Measure sidebar footer space before section-enter kicks off so `--dsh-activity-hub-list-limit` is ready on frame 0.
  useLayoutEffect(() => {
    if (!wide || shouldHide || sectionRef.current === null) {
      setListClipped(false)
      return
    }
    return observeSidebarFooterSpace(sectionRef.current, setListClipped, {
      limitProperty: LIST_LIMIT_PROP,
      headerSelector: '.dah-header',
      listSelector: '.dah-content',
      rowHeight: 44,
    })
  }, [wide, shouldHide])

  const section = usePresenceMotion<SectionSnapshot>(sectionRef, {
    visible: !shouldHide,
    enabled: wide,
    resetKey: String(wide),
    snapshot: { rows: projection.rows, statuses: projection.statuses, count, tone: projection.tone, empty, listExpanded },
    exitDurationMs: SECTION_EXIT_MS,
    transitionProperty: 'grid-template-rows',
    readLimit: el => el.style.getPropertyValue(LIST_LIMIT_PROP),
  })

  useEffect(() => {
    if (!wide && !shouldHide) return () => hub.setPopoverOpen(false)
  }, [hub, wide, shouldHide])

  const closePopover = (): void => {
    const popover = popoverRef.current
    if (!wide && popover && typeof popover.hidePopover === 'function') {
      try { popover.hidePopover() } catch { /* popover already closed */ }
    }
  }

  const focusHeading = (): void => {
    if (hub.runFocusFallback()) return
    headingRef.current?.focus({ preventScroll: true })
  }

  const overlayContext: ActivitySurfaceContext = {
    wide, closePopover, focusHeading,
    surface: wide ? 'sidebar' : 'popover',
    owner: 'footer',
  }
  // The surface that opened a source's overlay hosts it; the other one must not render a second copy.
  const overlays = projection.overlayOwner === 'footer'
    ? projection.overlays.map(({ sourceId, renderOverlay: Overlay }) =>
        <SourceBoundary key={sourceId}><Overlay {...overlayContext} /></SourceBoundary>)
    : null

  if (!section.mounted) return overlays

  const exiting = wide && section.exiting
  const view = section.snapshot
  const title = t('heading')
  const label = <span className="dah-label-group">
    <span className="dah-title">{title}</span>
    <span className="dah-count" data-tone={view.tone} aria-live={exiting ? undefined : 'polite'}>{view.count}</span>
  </span>
  const header = <header className="dah-header">
    <h2 id={exiting ? undefined : headingId}>
      {wide
        ? <Tooltip label={title} side="right" onlyWhenClipped disabled={exiting} portal>
            <button
              ref={exiting ? undefined : headingRef}
              type="button"
              className="dah-heading"
              aria-expanded={view.listExpanded}
              aria-controls={exiting ? undefined : paneId}
              aria-disabled={listClipped || undefined}
              disabled={exiting || undefined}
              onClick={() => {
                if (exiting || listClipped) return
                onExpandedChange(!expanded)
                setExpanded(!expanded)
              }}
            >
              {label}
              <span className="dah-arrow" aria-hidden="true"><IconTriangleRightFillRegular size={16} /></span>
            </button>
          </Tooltip>
        : label}
    </h2>
    {view.empty && <span id={exiting ? undefined : paneId} className="dah-empty" hidden={wide && !view.listExpanded}>{t('empty')}</span>}
  </header>
  const listResetKey = wide
    ? `wide:${String(section.epoch)}:${exiting ? 'exit' : view.listExpanded ? '1' : '0'}`
    : `popover:${String(section.epoch)}`
  const listContent = <div
    className="dah-content"
    role={exiting || view.empty ? undefined : 'group'}
    aria-labelledby={exiting || view.empty ? undefined : headingId}
    tabIndex={exiting || view.empty ? undefined : 0}
    aria-hidden={!wide && view.empty ? true : undefined}
  >
    <AnimatedRowList
      rows={view.rows}
      hub={hub}
      context={overlayContext}
      resetKey={listResetKey}
      ariaLabelledBy={headingId}
      animate={!exiting}
      forceExiting={exiting}
    />
    <AnimatedStatusList statuses={view.statuses} resetKey={listResetKey} animate={!exiting} forceExiting={exiting} />
  </div>
  const limitStyle = exiting && section.exitingLimit
    ? { [LIST_LIMIT_PROP]: section.exitingLimit } as CSSProperties
    : undefined

  return <>
    <section
      ref={sectionRef}
      className={wide ? 'dah dah-fold' : 'dah'}
      data-wide={String(wide)}
      data-atlas-landmark={exiting ? undefined : 'activity-hub'}
      data-motion={exiting ? 'exit' : undefined}
      inert={exiting || undefined}
      aria-hidden={exiting || undefined}
      aria-labelledby={exiting ? undefined : headingId}
      onTransitionEnd={exiting ? section.onTransitionEnd : undefined}
    >
      <style>{STYLES}</style>
      {wide
      ? <div className="dah-fold-inner" style={limitStyle}>
          {header}
          <div
            id={!exiting && !view.empty ? paneId : undefined}
            className="dah-pane"
            inert={!view.listExpanded || undefined}
            aria-hidden={view.empty || undefined}
          >
            <div className="dah-clip">{listContent}</div>
          </div>
        </div>
      : <>
          <button
            ref={headingRef}
            type="button"
            className="dah-badge"
            data-tone={view.tone}
            aria-label={view.count === undefined ? title : `${title} ${view.count}`}
            title={title}
            popoverTarget={popoverId}
          >
            <IconLayersOutlineMedium size={16} />
            {view.count !== undefined && <span>{view.count}</span>}
          </button>
          <div id={popoverId} ref={popoverRef} className="dah-popover" popover="auto"
            onToggle={event => hub.setPopoverOpen(event.newState === 'open')}>
            {header}
            {listContent}
          </div>
        </>}
    </section>
    {overlays}
  </>
}
