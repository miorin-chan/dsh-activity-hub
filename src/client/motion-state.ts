/** Pure state reconciliation and capability checks for Activity hub motion. */

import { prefersReducedMotion } from '@miorin/dsh-client-micro-ui/media'

export const ROW_EXIT_MS = 230
export const ROW_FLIP_MS = 240
export const SECTION_EXIT_MS = 240
export const STATUS_EXIT_MS = 200
export const PILL_EXIT_MS = 140
export const EXIT_FALLBACK_PAD_MS = 60

export const SLIDE_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)'

export interface MotionEntry<T> {
  readonly key: string
  readonly item: T
  readonly phase: 'live' | 'exit'
}

export function canAnimate(doc: Document | null | undefined = globalThis.document): boolean {
  const win = doc?.defaultView
  return Boolean(
    doc && win && !doc.hidden
    && typeof win.matchMedia === 'function'
    && !prefersReducedMotion(win)
    && typeof win.Element?.prototype?.animate === 'function',
  )
}

/** Keep departing items anchored in `'exit'` phase while animating; resurrect returning keys directly to `'live'`. */
export function reconcileEntries<T>(
  previous: readonly MotionEntry<T>[],
  next: readonly T[],
  getKey: (item: T) => string,
  animate: boolean,
): readonly MotionEntry<T>[] {
  const result: MotionEntry<T>[] = next.map(item => ({ key: getKey(item), item, phase: 'live' }))
  if (!animate || previous.length === 0) return result

  const nextKeys = new Set(result.map(entry => entry.key))
  let anchorKey: string | null = null
  let offset = 0
  for (const entry of previous) {
    if (nextKeys.has(entry.key)) {
      anchorKey = entry.key
      offset = 0
      continue
    }
    const anchorIndex = anchorKey === null ? -1 : result.findIndex(item => item.key === anchorKey)
    result.splice(anchorIndex < 0 ? offset : anchorIndex + 1 + offset, 0,
      entry.phase === 'exit' ? entry : { ...entry, phase: 'exit' })
    offset += 1
  }
  return result
}

/** True when at least two surviving keys changed relative order (requiring FLIP glide). */
export function survivingOrderChanged(prevKeys: readonly string[], nextKeys: readonly string[]): boolean {
  if (prevKeys.length < 2 || nextKeys.length < 2) return false
  const nextSet = new Set(nextKeys)
  const prevCommon = prevKeys.filter(key => nextSet.has(key))
  if (prevCommon.length < 2) return false
  const prevSet = new Set(prevCommon)
  let index = 0
  for (const key of nextKeys) {
    if (!prevSet.has(key)) continue
    if (key !== prevCommon[index++]) return true
  }
  return false
}
