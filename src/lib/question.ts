/** Subpath Host row (`@miorin/dsh-activity-hub/question`). */

import type { Context } from '@deepseek-ai/cordis'
import { activateSubplugin, SUBPLUGIN_QUESTION } from './subplugins.js'

export function apply(ctx: Pick<Context, 'inject'>): void {
  activateSubplugin(ctx, SUBPLUGIN_QUESTION)
}
