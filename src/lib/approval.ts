/** Subpath Host row (`@miorin/dsh-activity-hub/approval`). */

import type { Context } from '@deepseek-ai/cordis'
import { activateSubplugin, SUBPLUGIN_APPROVAL } from './subplugins.js'

export function apply(ctx: Pick<Context, 'inject'>): void {
  activateSubplugin(ctx, SUBPLUGIN_APPROVAL)
}
