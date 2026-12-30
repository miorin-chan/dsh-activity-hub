import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-shortcuts/client'
import type { OverlayHandle } from '@miorin/dsh-global-overlay'
import {
  OVERLAY_SHORTCUT_MODALS,
  OVERLAY_SHORTCUT_REGIONS,
  isOverlayShortcutContext,
  registerShortcutWithFallback,
} from '@miorin/dsh-global-overlay/shortcuts'
import { NS } from './locale.js'

type ShortcutCommand = Parameters<Context['shortcuts']['register']>[0]

/**
 * Register the Activity hub dialog command unbound by default. Users can assign keys in
 * Settings → Shortcuts; managed dialogs share the dsh-global-overlay scope, so the bound
 * keys close or switch to it.
 */
export function installDialogShortcut(ctx: Pick<Context, 'locale' | 'shortcuts'>, dialog: OverlayHandle): () => void {
  const t = ctx.locale.bind(NS)
  const command: ShortcutCommand = {
    id: 'activityHub.dialog' as ShortcutCommand['id'],
    label: () => t('dialogCommand'),
    aliases: ['activity hub', 'control hub'],
    defaults: {},
    regions: [...OVERLAY_SHORTCUT_REGIONS],
    modals: [...OVERLAY_SHORTCUT_MODALS],
    resolve: context => (
      isOverlayShortcutContext(context)
        ? { status: 'handled' as const, run: dialog.toggle }
        : { status: 'pass' as const }
    ),
  }
  return registerShortcutWithFallback(ctx.shortcuts, command, {
    onError: error => {
      console.warn(`${NS}: the dialog shortcut could not be registered`, error)
    },
  })
}
