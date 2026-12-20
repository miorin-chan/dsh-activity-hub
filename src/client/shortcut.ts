import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-shortcuts/client'
import type { DialogControls } from './dialog.js'
import { NS } from './locale.js'

type ShortcutCommand = Parameters<Context['shortcuts']['register']>[0]

const BINDING = { code: 'KeyE', modifiers: ['primary', 'shift'] } as const

/**
 * Toggle the dialog with Mod+Shift+E. The dialog names its own shortcut scope, so the same
 * keys close it. Linux Web keeps the browser's own Mod+Shift combinations and stays unbound.
 */
export function installDialogShortcut(ctx: Context, dialog: DialogControls): () => void {
  const t = ctx.locale.bind(NS)
  try {
    return ctx.shortcuts.register({
      id: 'activityHub.dialog' as ShortcutCommand['id'],
      label: () => t('dialogCommand'),
      aliases: ['activity hub', 'control hub'],
      defaults: {
        'desktop:macos': BINDING, 'desktop:windows': BINDING, 'desktop:linux': BINDING,
        'web:macos': BINDING, 'web:windows': BINDING,
      },
      regions: ['page', 'editable'],
      modals: ['sidebar', NS],
      resolve: ({ modal, region }) => region !== 'terminal' && (modal === null || modal === 'sidebar' || modal === NS)
        ? { status: 'handled', run: dialog.toggle }
        : { status: 'pass' },
    })
  } catch (error) {
    console.warn(`${NS}: the dialog shortcut could not be registered`, error)
    return () => {}
  }
}
