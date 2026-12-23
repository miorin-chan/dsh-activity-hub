import { Component, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactElement } from 'react'
import { createPortal } from 'react-dom'
import { IconLayersOutlineMedium, IconTriangleRightFillRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { OverlayHandle } from '@miorin/dsh-global-overlay'
import { observeSidebarFooterSpace, useBlankHeaderAnchor, useSidebarCollapsed } from '@miorin/dsh-sidebar-anchors'
import { footerState, type ActivityHubController, type HubRow, type OverlayOwner } from './hub.js'
import type { NS } from './locale.js'
import type { PreferencesStore } from './preferences.js'
import type { ActivityActivateContext, ActivityOverlayContext } from './protocol.js'
import { HEADER_PILL_STYLES, STYLES } from './styles.js'

type Common = PropsLocale<typeof NS> & { hub: ActivityHubController }
export const HEADER_ORDER = -80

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

function ActivityHeaderButton({ hub, dialog, t }: Common & { dialog: OverlayHandle }) {
  const projection = useSyncExternalStore(hub.projection.subscribe, hub.projection.getSnapshot)
  const dialogOpen = useSyncExternalStore(hub.api.surface.subscribe, () => hub.api.surface.getSnapshot().dialogOpen)
  if (!projection.total && !projection.statuses.length) return null
  const label = t('heading')
  const count = projection.total > 0 ? projection.total : undefined
  const tooltip = count === undefined ? label : `${label} · ${t(count === 1 ? 'countOne' : 'countOther', { n: count })}`
  return <>
    <style>{HEADER_PILL_STYLES}</style>
    <Tooltip label={tooltip} side="bottom" delayMs={500} disabled={dialogOpen} portal>
      <button
        type="button"
        className="dah-header-pill"
        data-dsh-activity-hub-pill=""
        data-atlas-landmark="activity-hub"
        data-tone={projection.tone}
        data-open={dialogOpen || undefined}
        aria-label={tooltip}
        aria-haspopup="dialog"
        aria-expanded={dialogOpen}
        onClick={() => { dialog.toggle() }}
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
  return <>
    <span ref={probeRef} hidden />
    {collapsed && <ActivityHeaderButton hub={hub} dialog={dialog} t={t} />}
  </>
}

/** Blank Hero fallback anchored before `[data-conversation-header-corner]` when `header.utilities` is absent. */
export function ActivityBlankHeaderPill({ hub, dialog, t }: Common & { dialog: OverlayHandle }) {
  const visible = useSyncExternalStore(hub.projection.subscribe, () => {
    const snap = hub.projection.getSnapshot()
    return snap.total > 0 || snap.statuses.length > 0
  })
  const target = useBlankHeaderAnchor(visible, { order: HEADER_ORDER, attr: 'data-dsh-activity-hub-blank' })
  if (target === null) return null
  return createPortal(<ActivityHeaderButton hub={hub} dialog={dialog} t={t} />, target)
}

export function RowItem({ row, hub, context }: {
  row: HubRow
  hub: ActivityHubController
  context: ActivitySurfaceContext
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
        {item.meta && <span className="dah-meta" role={item.receipt ? 'status' : undefined}>{item.meta}</span>}
      </span>}
    </span>
  </>

  return <li data-hub-row-key={row.key} data-hub-source={row.sourceId}>
    {item.interactive
      ? <button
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
        >
          {inner}
        </button>
      : <div className="dah-row" aria-current={item.current ? 'page' : undefined} data-receipt={item.receipt} title={tooltip}>{inner}</div>}
  </li>
}

export function ActivityFooter({ hub, prefs, t, wide, initialExpanded, onExpandedChange }: Common & {
  prefs: PreferencesStore
  wide: boolean
  initialExpanded: boolean
  onExpandedChange: (expanded: boolean) => void
}) {
  const projection = useSyncExternalStore(hub.projection.subscribe, hub.projection.getSnapshot)
  const settings = useSyncExternalStore(prefs.subscribe, prefs.getSnapshot)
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

  // Auto-expand only when a brand-new attention item arrives and the preference is enabled.
  useEffect(() => {
    if (seenAttentionRef.current === projection.attentionRevision) return
    seenAttentionRef.current = projection.attentionRevision
    if (projection.attentionKeys.length && settings.autoExpandAttention && !projection.autoExpandSuppressed) {
      setExpanded(true)
      onExpandedChange(true)
    }
  }, [
    projection.attentionRevision,
    projection.attentionKeys.length,
    projection.autoExpandSuppressed,
    settings.autoExpandAttention,
    onExpandedChange,
  ])

  const { empty, hidden: shouldHide, count } = footerState(projection, wide, settings.hideWhenEmpty)

  useLayoutEffect(() => {
    if (!wide || shouldHide || sectionRef.current === null) {
      setListClipped(false)
      return
    }
    return observeSidebarFooterSpace(sectionRef.current, setListClipped, {
      limitProperty: '--dsh-activity-hub-list-limit',
      headerSelector: '.dah-header',
      listSelector: '.dah-content',
      rowHeight: 44,
    })
  }, [wide, shouldHide])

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

  if (shouldHide) return overlays

  const title = t('heading')
  const listExpanded = expanded && !listClipped
  const label = <span className="dah-label-group">
    <span className="dah-title">{title}</span>
    <span className="dah-count" data-tone={projection.tone} aria-live="polite">{count}</span>
  </span>
  const header = <header className="dah-header">
    <h2 id={headingId}>
      {wide ? <Tooltip label={title} side="right" onlyWhenClipped portal>
        <button
          ref={headingRef}
          type="button"
          className="dah-heading"
          aria-expanded={listExpanded}
          aria-controls={paneId}
          aria-disabled={listClipped || undefined}
          onClick={() => {
            if (listClipped) return
            onExpandedChange(!expanded)
            setExpanded(!expanded)
          }}
        >
          {label}
          <span className="dah-arrow" aria-hidden="true"><IconTriangleRightFillRegular size={16} /></span>
        </button>
      </Tooltip> : label}
    </h2>
    {empty && <span id={paneId} className="dah-empty" hidden={wide && !listExpanded}>{t('empty')}</span>}
  </header>
  const listContent = !empty && <div className="dah-content" role="group" aria-labelledby={headingId} tabIndex={0}>
    {projection.rows.length > 0 && <ul className="dah-list" aria-labelledby={headingId}>
      {projection.rows.map(row => <RowItem key={row.key} row={row} hub={hub} context={overlayContext} />)}
    </ul>}
    {projection.statuses.length > 0 && <div className="dah-statuses" role="status">
      {projection.statuses.map(notice => <span key={notice.sourceId}>{notice.message}</span>)}
    </div>}
  </div>

  return <>
    <section
      ref={sectionRef}
      className="dah"
      data-wide={String(wide)}
      data-atlas-landmark="activity-hub"
      aria-labelledby={headingId}
    >
      <style>{STYLES}</style>
      {wide
      ? <>
          {header}
          {!empty && <div id={paneId} className="dah-pane" inert={!listExpanded}>
            <div className="dah-clip">{listContent}</div>
          </div>}
        </>
      : <>
          <button
            ref={headingRef}
            type="button"
            className="dah-badge"
            data-tone={projection.tone}
            aria-label={count === undefined ? title : `${title} ${count}`}
            title={title}
            popoverTarget={popoverId}
          >
            <IconLayersOutlineMedium size={16} />
            {count !== undefined && <span>{count}</span>}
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
