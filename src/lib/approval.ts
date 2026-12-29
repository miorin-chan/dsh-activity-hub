/** Subpath Host row (`@miorin/dsh-activity-hub/approval`). */

import type { Context } from '@deepseek-ai/cordis'
import { activateSubplugin, SUBPLUGIN_APPROVAL } from './subplugins.js'

export function apply(ctx: Context): void {
  activateSubplugin(ctx, SUBPLUGIN_APPROVAL)
}
