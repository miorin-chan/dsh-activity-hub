/**
 * Shared Host/Client protocol constants, registry interface, and payload
 * validator for `@miorin/dsh-activity-hub` built-in sub-plugins.
 */

import type { Context } from '@deepseek-ai/cordis'

export const PLUGIN_ID = 'dsh-activity-hub'
export const SUBPLUGINS_PATH = '/api/dsh-activity-hub.subplugins'
export const SUBPLUGIN_JOBS = 'background-jobs'
export const SUBPLUGIN_APPROVAL = 'approval'
export const SUBPLUGIN_QUESTION = 'question'

export interface ActivityHubHostService {
  /** Mark a sub-plugin row active for the caller's lifetime; returns its disposer. */
  activate(id: string): () => void
  /** Sorted snapshot of currently active sub-plugin identifiers. */
  list(): readonly string[]
  /** Whether a specific sub-plugin row currently has at least one active registration. */
  isActive(id: string): boolean
  /** Subscribe to active-set transitions (`0 <-> 1`). Returns an idempotent disposer. */
  subscribe(listener: () => void): () => void
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    dshActivityHubHost: ActivityHubHostService
  }
}

/**
 * Register a subpath Host row without a top-level `inject` export so enabled
 * sub-plugin rows reach `fiberPhase: 'active'` immediately even when the root
 * row is disabled, while still binding/unbinding cleanly with the root service.
 */
export function activateSubplugin(ctx: Pick<Context, 'inject'>, id: string): void {
  ctx.inject(['dshActivityHubHost'], (scope: Pick<Context, 'effect' | 'dshActivityHubHost'>) => {
    scope.effect(() => scope.dshActivityHubHost.activate(id), `${PLUGIN_ID}: ${id} subplugin`)
  })
}

/** Validate the JSON payload returned by `GET /api/dsh-activity-hub.subplugins`. */
export function parseSubpluginsPayload(value: unknown): readonly string[] | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const subplugins = (value as { subplugins?: unknown }).subplugins
  if (!Array.isArray(subplugins)) return null
  const unique = new Set<string>()
  for (const item of subplugins) {
    if (typeof item !== 'string') return null
    const trimmed = item.trim()
    if (trimmed !== '') unique.add(trimmed)
  }
  return [...unique].sort()
}
