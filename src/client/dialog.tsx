import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import type { KeyboardEvent } from 'react'
import { Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { OVERLAY_MODAL, type OverlayHandle } from '@miorin/dsh-global-overlay'
import type { ActivityHubController } from './hub.js'
import { NS } from './locale.js'
import { DIALOG_STYLES, SHARED_STYLES } from './styles.js'
import { RowItem, SourceBoundary, type ActivitySurfaceContext } from './view.js'

/** Arrow keys and Home/End walk the interactive rows; Enter and Space keep each button's own behavior. */
function moveFocus(event: KeyboardEvent<HTMLDivElement>): void {
  if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229
    || event.ctrlKey || event.altKey || event.metaKey) return
  const rows = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button.dah-row:not(:disabled)')]
  if (rows.length === 0) return
  const index = rows.indexOf(event.currentTarget.ownerDocument.activeElement as HTMLButtonElement)
  const last = rows.length - 1
  const next = event.key === 'Home' ? 0
    : event.key === 'End' ? last
    : event.key === 'ArrowDown' ? (index < 0 ? 0 : Math.min(last, index + 1))
    : event.key === 'ArrowUp' ? (index < 0 ? last : Math.max(0, index - 1))
    : -1
  if (next < 0) return
  event.preventDefault()
  rows[next].focus()
}

/**
 * The Activity hub as a dialog over the page: the same sorted rows, counts, and source
 * overlays as the sidebar list, mounted by OverlayOutlet while this provider is active.
 * The list keeps keyboard focus until the user moves it to a row, so opening the dialog
 * and pressing Enter never answers a pending request.
 */
export function ActivityDialog({ hub, dialog, t }: PropsLocale<typeof NS> & {
  hub: ActivityHubController
  dialog: OverlayHandle
}) {
  const projection = useSyncExternalStore(hub.projection.subscribe, hub.projection.getSnapshot)
  const bodyRef = useRef<HTMLDivElement>(null)

  // An open dialog is a list surface: lazy sources stay connected, and a new attention item is
  // already visible here, so the sidebar list stays as the user left it.
  useLayoutEffect(() => {
    hub.setDialogOpen(true)
    const release = hub.api.suppressAutoExpand?.()
    return () => {
      release?.()
      hub.setDialogOpen(false)
    }
  }, [hub])

  const focusHeading = (): void => {
    if (hub.runFocusFallback()) return
    bodyRef.current?.focus({ preventScroll: true })
  }
  const context: ActivitySurfaceContext = {
    wide: true,
    surface: 'overlay',
    owner: 'dialog',
    closePopover: dialog.close,
    focusHeading,
  }
  // Only the surface that opened a source's overlay hosts it; the sidebar renders the others.
  const overlays = projection.overlayOwner === 'dialog'
    ? projection.overlays.map(({ sourceId, renderOverlay: Overlay }) =>
        <SourceBoundary key={sourceId}><Overlay {...context} /></SourceBoundary>)
    : null
  const title = t('heading')
  const count = projection.incomplete && !projection.total ? undefined : projection.total

  return <>
    <Modal
      open
      onClose={dialog.close}
      title={title}
      closeLabel={t('close')}
      shortcutModal={OVERLAY_MODAL}
      className="dah dah-dialog"
      contentClassName="dah-dialog-content"
      footer={<span className="dah-dialog-count" role="status">
        {count === undefined ? '' : t(count === 1 ? 'countOne' : 'countOther', { n: count })}
      </span>}
    >
      <style>{SHARED_STYLES}{DIALOG_STYLES}</style>
      <div
        ref={bodyRef}
        className="dah-dialog-body"
        role="group"
        aria-label={title}
        tabIndex={0}
        data-modal-autofocus
        onKeyDown={moveFocus}
      >
        {projection.rows.length > 0
          ? <ul className="dah-list">
              {projection.rows.map(row => <RowItem key={row.key} row={row} hub={hub} context={context} />)}
            </ul>
          : <p className="dah-dialog-empty" role="status">{t('empty')}</p>}
        {projection.statuses.length > 0 && <div className="dah-statuses" role="status">
          {projection.statuses.map(notice => <span key={notice.sourceId}>{notice.message}</span>)}
        </div>}
      </div>
    </Modal>
    {overlays}
  </>
}
