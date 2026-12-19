import { Component, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { PanelInfo } from '@deepseek-ai/dsh-client-ui-layout/client'
import { IconTriangleRightFillRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { observeSidebarFooterSpace } from '@miorin/dsh-sidebar-anchors'
import type { ActivityHubController, HubRow } from './hub.js'
import type { NS } from './locale.js'
import type { PreferencesStore } from './preferences.js'
import type { ActivityOverlayContext } from './protocol.js'
import { STYLES } from './styles.js'

type Common = PropsLocale<typeof NS> & {
  ctx: Context
  hub: ActivityHubController
}

function HubGlyph() {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
    <circle cx="8" cy="8" r="6" />
    <path d="M8 4.2V8l2.9 1.7" strokeLinecap="round" />
  </svg>
}

class OverlayBoundary extends Component<{ sourceId: string, children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false }
  static getDerivedStateFromError() { return { crashed: true } }
  render() { return this.state.crashed ? null : this.props.children }
}

/** Narrow-screen header / overlay shortcut: appears only while an attention item waits. */
export function ActivityShortcut({ ctx, hub, t, overlay, usePanelInfo }: Common & Pick<PropsRuntime<'shell.overlay'>, 'usePanelInfo'> & { overlay: boolean }) {
  const projection = useSyncExternalStore(hub.projection.subscribe, hub.projection.getSnapshot)
  const inConversation = usePanelInfo((state: PanelInfo) => state.activePanelId === null)
  if (projection.attentionCount === 0 || !inConversation) return null
  const label = t('heading')
  return <>
    <style>{STYLES}</style>
    <button
      type="button"
      className="dah-shortcut"
      data-overlay={overlay}
      aria-label={`${label} ${projection.attentionCount}`}
      title={label}
      onClick={() => ctx.layout.toggleSidebar()}
    >
      <HubGlyph />
      <span>{label}</span>
      {projection.attentionCount}
    </button>
  </>
}

function RowItem({ row, surface, hub, closePopover, focusHeading }: {
  row: HubRow
  surface: 'sidebar' | 'popover'
  hub: ActivityHubController
  closePopover: () => void
  focusHeading: () => void
}) {
  const { item } = row
  const interactive = item.interactive !== false && item.receipt === undefined
  const tooltip = item.tooltip ?? (item.subtitle ? `${item.title} (${item.kindLabel})\n${item.subtitle}` : `${item.title} (${item.kindLabel})`)
  const inner = <>
    <span className="dah-dot" data-tone={item.tone} aria-hidden="true" />
    <span className="dah-body">
      <span className="dah-top">
        <bdi className="dah-row-title">{item.title}</bdi>
        <span className="dah-kind">{item.kindLabel}</span>
      </span>
      {(item.subtitle || item.meta) && <span className="dah-sub">
        <bdi className="dah-source">{item.subtitle ?? ''}</bdi>
        {item.meta && <span className="dah-meta" role={item.receipt ? 'status' : undefined}>{item.meta}</span>}
      </span>}
    </span>
  </>

  return <li data-hub-row-key={row.key} data-hub-source={row.sourceId}>
    {interactive
      ? <button
          type="button"
          className="dah-row"
          aria-haspopup={item.ariaHasPopup}
          aria-expanded={item.ariaHasPopup ? item.active === true : undefined}
          title={tooltip}
          onClick={event => {
            if (event.detail > 1) return
            hub.activate(row.sourceId, item.id, {
              rowElement: event.currentTarget,
              event: event.nativeEvent,
              surface,
              closePopover,
              focusHeading,
            })
          }}
        >
          {inner}
        </button>
      : <div className="dah-row" data-receipt={item.receipt} title={tooltip}>{inner}</div>}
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
  const seenAttentionRef = useRef<Set<string>>(new Set(projection.attentionKeys))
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
    const previous = seenAttentionRef.current
    const hasNewAttention = projection.attentionKeys.some(key => !previous.has(key))
    seenAttentionRef.current = new Set(projection.attentionKeys)
    if (hasNewAttention && settings.autoExpandAttention) {
      setExpanded(true)
      onExpandedChange(true)
    }
  }, [projection.attentionKeys, settings.autoExpandAttention, onExpandedChange])

  const shouldHide = settings.hideWhenEmpty
    && projection.rows.length === 0
    && !projection.keepMounted
    && projection.statuses.length === 0

  useLayoutEffect(() => {
    if (!wide || shouldHide || sectionRef.current === null) {
      setListClipped(false)
      return
    }
    return observeSidebarFooterSpace(sectionRef.current, setListClipped, {
      limitProperty: '--dsh-activity-hub-list-limit',
      headerSelector: '.dah-header',
      listSelector: '.dah-list',
      rowHeight: 44,
      labelBottom: 23,
    })
  }, [wide, shouldHide])

  useEffect(() => {
    const popover = popoverRef.current
    if (wide || shouldHide || popover === null) {
      hub.setPopoverOpen(false)
      return
    }
    const onToggle = (event: Event) => {
      const state = (event as ToggleEvent).newState
      hub.setPopoverOpen(state === 'open')
    }
    popover.addEventListener('toggle', onToggle)
    return () => {
      popover.removeEventListener('toggle', onToggle)
      hub.setPopoverOpen(false)
    }
  }, [hub, wide, shouldHide])

  const closePopover = (): void => {
    const popover = popoverRef.current
    if (!wide && popover && typeof popover.hidePopover === 'function') {
      try { popover.hidePopover() } catch { /* popover already closed */ }
    }
  }

  const focusHeading = (): void => {
    headingRef.current?.focus({ preventScroll: true })
  }

  const overlayContext: ActivityOverlayContext = { wide, closePopover, focusHeading }
  const overlays = projection.overlays.map(({ sourceId, renderOverlay }) =>
    <OverlayBoundary key={sourceId} sourceId={sourceId}>
      {renderOverlay(overlayContext)}
    </OverlayBoundary>,
  )

  if (shouldHide) {
    return overlays.length > 0 ? <>{overlays}</> : null
  }

  const title = t('heading')
  const listExpanded = expanded && !listClipped
  const listContent = (surface: 'sidebar' | 'popover') => <>
    {projection.rows.length > 0
      ? <ul className="dah-list" tabIndex={0} aria-labelledby={headingId}>
          {projection.rows.map(row => <RowItem
            key={row.key}
            row={row}
            surface={surface}
            hub={hub}
            closePopover={closePopover}
            focusHeading={focusHeading}
          />)}
        </ul>
      : projection.statuses.length === 0 && <p className="dah-empty">{t('empty')}</p>}
    {projection.statuses.length > 0 && <div className="dah-statuses" role="status">
      {projection.statuses.map(notice => <span key={notice.sourceId}>{notice.message}</span>)}
    </div>}
  </>

  return <>
    <section
      ref={sectionRef}
      className="dah"
      data-wide={String(wide)}
      data-list-clipped={listClipped ? '' : undefined}
      aria-labelledby={headingId}
    >
      <style>{STYLES}</style>
      {wide
      ? <>
          <header className="dah-header">
            <h2 id={headingId}>
              <Tooltip label={title} side="right" onlyWhenClipped portal>
                <button
                  ref={headingRef}
                  type="button"
                  className="dah-heading"
                  aria-expanded={listExpanded}
                  aria-controls={paneId}
                  aria-disabled={listClipped || undefined}
                  onClick={() => {
                    if (listClipped) return
                    const next = !expanded
                    onExpandedChange(next)
                    setExpanded(next)
                  }}
                >
                  <span className="dah-label-group">
                    <span className="dah-title">{title}</span>
                    <span className="dah-count" data-tone={projection.tone} aria-live="polite">{projection.total}</span>
                  </span>
                  <span className="dah-arrow" aria-hidden="true">
                    <IconTriangleRightFillRegular size={16} />
                  </span>
                </button>
              </Tooltip>
            </h2>
          </header>
          <div id={paneId} className="dah-pane" ref={el => { if (el !== null) el.inert = !listExpanded }}>
            <div className="dah-clip">{listContent('sidebar')}</div>
          </div>
        </>
      : <>
          <button
            ref={headingRef}
            type="button"
            className="dah-badge"
            data-tone={projection.tone}
            aria-label={`${title} ${projection.total}`}
            title={title}
            popoverTarget={popoverId}
          >
            <HubGlyph />
            <span>{projection.total}</span>
          </button>
          <div id={popoverId} ref={popoverRef} className="dah-popover" popover="auto">
            <header className="dah-header">
              <h2 id={headingId}>
                <span className="dah-label-group" style={{ paddingInlineStart: 4 }}>
                  <span className="dah-title">{title}</span>
                  <span className="dah-count" data-tone={projection.tone} aria-live="polite">{projection.total}</span>
                </span>
              </h2>
            </header>
            {listContent('popover')}
          </div>
        </>}
    </section>
    {overlays}
  </>
}
