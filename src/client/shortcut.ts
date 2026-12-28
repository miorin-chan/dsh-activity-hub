import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-shortcuts/client'
import type { OverlayHandle } from '@miorin/dsh-global-overlay'
import { registerOverlayShortcut } from '@miorin/dsh-global-overlay/shortcuts'
import { NS } from './locale.js'

type ShortcutCommand = Parameters<Context['shortcuts']['register']>[0]

const BINDING = { code: 'KeyE', modifiers: ['primary', 'shift'] } as const

/**
 * Toggle the dialog with Mod+Shift+E. Managed dialogs share the dsh-global-overlay scope, so the same
 * keys close or switch to it. Linux Web keeps the browser's own Mod+Shift combinations and stays unbound.
 */
export function installDialogShortcut(ctx: Context, dialog: OverlayHandle): () => void {
  const t = ctx.locale.bind(NS)
  return registerOverlayShortcut(ctx.shortcuts, {
    id: 'activityHub.dialog' as ShortcutCommand['id'],
    label: () => t('dialogCommand'),
    aliases: ['activity hub', 'control hub'],
    binding: BINDING,
    run: dialog.toggle,
    onConflict: error => {
      console.warn(`${NS}: the default dialog shortcut binding is unavailable`, error)
    },
    onError: error => {
      console.warn(`${NS}: the dialog shortcut could not be registered`, error)
    },
  })
}
