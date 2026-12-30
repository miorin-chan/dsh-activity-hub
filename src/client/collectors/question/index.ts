import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { PluginContext } from '../../index.js'
import type { SidebarActivityHubV1 } from '../../protocol.js'
import { disposeFork } from '../shared.js'
import { createDrafts } from './draft.js'
import { QUESTION_LABELS, QUESTION_NS } from './locale.js'
import { createSource } from './source.js'

export type QuestionContext = PluginContext & Pick<Context, 'sessions' | 'uiSession' | 'uiWorkspace'>

export { QUESTION_SOURCE_ID } from './source.js'

export function mountQuestion(ctx: Pick<Context, 'inject'>, hub: SidebarActivityHubV1): () => void {
  const fork = ctx.inject(['sessions', 'uiSession', 'uiWorkspace'], (scope: QuestionContext) => {
    scope.effect(() => scope.locale.register(QUESTION_NS, QUESTION_LABELS), `${QUESTION_NS}: locale`)
    scope.effect(() => {
      const drafts = createDrafts()
      const feed = createSource(scope, drafts)
      // Preserve deferral if an ancient pre-split mixed `dsh-approval-inbox` is still loaded.
      const unregister = hub.registerConditionalSource!(feed.source, ['dsh-approval-inbox'])
      return () => {
        feed.dispose()
        unregister()
      }
    }, `${QUESTION_NS}: source`)
  })
  return () => disposeFork(fork)
}
