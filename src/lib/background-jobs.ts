/** Subpath Host row (`@miorin/dsh-activity-hub/background-jobs`). */

import type { Context } from '@deepseek-ai/cordis'
import { activateSubplugin, SUBPLUGIN_JOBS } from './subplugins.js'

export function apply(ctx: Pick<Context, 'inject'>): void {
  activateSubplugin(ctx, SUBPLUGIN_JOBS)
}
