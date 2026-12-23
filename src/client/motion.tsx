import { Component, createRef, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { AriaRole, ReactNode, RefObject, TransitionEvent } from 'react'
import {
  canAnimate,
  EXIT_FALLBACK_PAD_MS,
  reconcileEntries,
  ROW_EXIT_MS,
  ROW_FLIP_MS,
  SLIDE_EASING,
  survivingOrderChanged,
  type MotionEntry,
} from './motion-state.js'

function subscribeMotionAbort(doc: Document | null | undefined, onAbort: () => void): () => void {
  const win = doc?.defaultView
  if (!doc || !win) return () => {}
  const onHide = (): void => { if (doc.hidden) onAbort() }
  const media = typeof win.matchMedia === 'function' ? win.matchMedia('(prefers-reduced-motion: reduce)') : null
  const onReduce = (): void => { if (media?.matches) onAbort() }
  doc.addEventListener('visibilitychange', onHide)
  media?.addEventListener?.('change', onReduce)
  return () => {
    doc.removeEventListener('visibilitychange', onHide)
    media?.removeEventListener?.('change', onReduce)
  }
}

/** Establish the before-change style of newly entering elements before releasing them to transition on frame 0. */
function flushEnterStart(elements: readonly HTMLElement[], prop: 'gridTemplateRows' | 'opacity'): void {
  for (const el of elements) {
    const win = el.ownerDocument.defaultView
    if (!win) continue
    void win.getComputedStyle(el)[prop]
    void win.getComputedStyle(el).opacity
    const inner = el.firstElementChild
    if (inner instanceof win.HTMLElement) {
      void win.getComputedStyle(inner).opacity
      void win.getComputedStyle(inner).transform
    }
  }
}

export interface AnimatedListProps<T> {
  readonly as: 'ul' | 'div'
  readonly className: string
  readonly itemClassName: string
  readonly items: readonly T[]
  readonly getKey: (item: T) => string
  readonly renderItem: (item: T, exiting: boolean) => ReactNode
  readonly resetKey: string
  readonly exitDurationMs?: number
  readonly ariaLabelledBy?: string
  readonly role?: AriaRole
  readonly animate?: boolean
  readonly forceExiting?: boolean
  readonly liveItemProps?: (item: T) => Record<string, string | undefined>
}

interface AnimatedListState<T> {
  readonly resetKey: string
  readonly entries: readonly MotionEntry<T>[]
}

/** Keyed list that slides entering tracks open, collapses departing inert ghosts, and FLIP-glides reorders. */
export class AnimatedList<T> extends Component<AnimatedListProps<T>, AnimatedListState<T>> {
  private readonly listRef = createRef<HTMLElement>()
  private readonly nodes = new Map<string, HTMLElement>()
  private readonly binders = new Map<string, (node: HTMLElement | null) => void>()
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>()
  private readonly flips = new Map<HTMLElement, Animation>()
  private stopAbort?: () => void

  constructor(props: AnimatedListProps<T>) {
    super(props)
    this.state = {
      resetKey: props.resetKey,
      entries: props.items.map(item => ({ key: props.getKey(item), item, phase: 'live' })),
    }
  }

  static getDerivedStateFromProps<T>(props: AnimatedListProps<T>, state: AnimatedListState<T>): AnimatedListState<T> | null {
    const animate = props.animate !== false && props.resetKey === state.resetKey && canAnimate()
    const entries = reconcileEntries(state.entries, props.items, props.getKey, animate)
    if (
      props.resetKey === state.resetKey
      && entries.length === state.entries.length
      && entries.every((e, i) => e.key === state.entries[i].key && e.phase === state.entries[i].phase && e.item === state.entries[i].item)
    ) return null
    return { resetKey: props.resetKey, entries }
  }

  override componentDidMount(): void {
    this.stopAbort = subscribeMotionAbort(this.listRef.current?.ownerDocument, this.settleAll)
  }

  override getSnapshotBeforeUpdate(prevProps: AnimatedListProps<T>, prevState: AnimatedListState<T>): Map<string, number> | null {
    const list = this.listRef.current
    if (!list || this.props.animate === false || prevProps.resetKey !== this.props.resetKey || !canAnimate(list.ownerDocument)) {
      return null
    }
    const prevLive = prevState.entries.filter(e => e.phase === 'live').map(e => e.key)
    const nextLive = this.state.entries.filter(e => e.phase === 'live').map(e => e.key)
    if (!survivingOrderChanged(prevLive, nextLive)) return null
    const nextSet = new Set(nextLive)
    const tops = new Map<string, number>()
    for (const key of prevLive) {
      if (!nextSet.has(key)) continue
      const el = this.nodes.get(key)
      if (el) tops.set(key, el.getBoundingClientRect().top)
    }
    return tops.size > 0 ? tops : null
  }

  override componentDidUpdate(
    prevProps: AnimatedListProps<T>,
    prevState: AnimatedListState<T>,
    snapshot: Map<string, number> | null,
  ): void {
    const doc = this.listRef.current?.ownerDocument
    if (this.props.animate === false || prevProps.resetKey !== this.props.resetKey || !canAnimate(doc)) {
      this.clearTimers()
      this.cancelFlips()
      return
    }

    const prevKeys = new Set(prevState.entries.map(e => e.key))
    const entering: HTMLElement[] = []
    for (const entry of this.state.entries) {
      if (entry.phase !== 'live' || prevKeys.has(entry.key)) continue
      const el = this.nodes.get(entry.key)
      if (!el) continue
      // Park newly added items at 0fr before FLIP measures surviving neighbors.
      el.setAttribute('data-motion-instant', '')
      el.setAttribute('data-motion', 'enter')
      entering.push(el)
    }

    if (entering.length > 0) flushEnterStart(entering, 'gridTemplateRows')

    if (snapshot !== null) {
      this.cancelFlips()
      for (const [key, beforeTop] of snapshot) {
        const el = this.nodes.get(key)
        if (!el || typeof el.animate !== 'function') continue
        const dy = beforeTop - el.getBoundingClientRect().top
        if (Math.abs(dy) < 0.5) continue
        const anim = el.animate(
          [{ transform: `translateY(${String(dy)}px)` }, { transform: 'translateY(0)' }],
          { duration: ROW_FLIP_MS, easing: SLIDE_EASING },
        )
        this.flips.set(el, anim)
        anim.onfinish = () => { if (this.flips.get(el) === anim) this.flips.delete(el) }
      }
    }

    for (const el of entering) {
      el.removeAttribute('data-motion-instant')
      el.removeAttribute('data-motion')
    }

    const exitingKeys = new Set(this.state.entries.filter(e => e.phase === 'exit').map(e => e.key))
    for (const [key, timer] of this.timers) {
      if (!exitingKeys.has(key)) { clearTimeout(timer); this.timers.delete(key) }
    }
    const timeoutMs = (this.props.exitDurationMs ?? ROW_EXIT_MS) + EXIT_FALLBACK_PAD_MS
    for (const key of exitingKeys) {
      if (!this.timers.has(key)) this.timers.set(key, setTimeout(() => { this.finishExit(key) }, timeoutMs))
    }
  }

  override componentWillUnmount(): void {
    this.stopAbort?.()
    this.clearTimers()
    this.cancelFlips()
    this.nodes.clear()
    this.binders.clear()
  }

  private readonly settleAll = (): void => {
    this.clearTimers()
    this.cancelFlips()
    this.setState(prev => prev.entries.some(e => e.phase === 'exit')
      ? { ...prev, entries: prev.entries.filter(e => e.phase === 'live') }
      : null)
  }

  private finishExit(key: string): void {
    const timer = this.timers.get(key)
    if (timer !== undefined) { clearTimeout(timer); this.timers.delete(key) }
    this.setState(prev => prev.entries.some(e => e.key === key && e.phase === 'exit')
      ? { ...prev, entries: prev.entries.filter(e => !(e.key === key && e.phase === 'exit')) }
      : null)
  }

  private clearTimers(): void {
    for (const timer of this.timers.values()) clearTimeout(timer)
    this.timers.clear()
  }

  private cancelFlips(): void {
    for (const anim of this.flips.values()) { anim.onfinish = null; anim.cancel() }
    this.flips.clear()
  }

  private bindNode(key: string): (node: HTMLElement | null) => void {
    let binder = this.binders.get(key)
    if (!binder) {
      binder = node => {
        if (node) this.nodes.set(key, node)
        else { this.nodes.delete(key); this.binders.delete(key) }
      }
      this.binders.set(key, binder)
    }
    return binder
  }

  override render(): ReactNode {
    const { as, className, itemClassName, renderItem, ariaLabelledBy, role, liveItemProps, forceExiting } = this.props
    const { entries } = this.state
    const hasLive = !forceExiting && entries.some(e => e.phase === 'live')
    const children = entries.map(entry => {
      const exiting = forceExiting === true || entry.phase === 'exit'
      const props = {
        ref: this.bindNode(entry.key),
        className: `dah-fold ${itemClassName}`,
        'data-motion': entry.phase === 'exit' ? 'exit' : undefined,
        inert: exiting || undefined,
        'aria-hidden': exiting || undefined,
        onTransitionEnd: entry.phase === 'exit'
          ? (e: TransitionEvent<HTMLElement>) => {
              if (e.target === e.currentTarget && e.propertyName === 'grid-template-rows') this.finishExit(entry.key)
            }
          : undefined,
        ...(exiting ? undefined : liveItemProps?.(entry.item)),
      }
      const inner = <div className="dah-fold-inner">{renderItem(entry.item, exiting)}</div>
      return as === 'ul' ? <li key={entry.key} {...props}>{inner}</li> : <div key={entry.key} {...props}>{inner}</div>
    })

    return as === 'ul'
      ? <ul ref={this.listRef as RefObject<HTMLUListElement>} className={className}
          aria-labelledby={hasLive ? ariaLabelledBy : undefined} aria-hidden={hasLive ? undefined : true}>{children}</ul>
      : <div ref={this.listRef as RefObject<HTMLDivElement>} className={className}
          role={hasLive ? role : undefined} aria-hidden={hasLive ? undefined : true}>{children}</div>
  }
}

export interface PresenceResult<T> {
  readonly mounted: boolean
  readonly exiting: boolean
  readonly epoch: number
  readonly snapshot: T
  readonly exitingLimit: string
  readonly onTransitionEnd: (event: TransitionEvent<HTMLElement>) => void
}

interface PresenceState<T> {
  readonly mounted: boolean
  readonly phase: 'steady' | 'enter' | 'exit'
  readonly epoch: number
  readonly prevVisible: boolean
  readonly prevResetKey: string
  readonly exiting?: { readonly snapshot: T; readonly limit: string }
}

/** Smoothly mounts and unmounts a whole surface using `data-motion`, freezing its last visible snapshot during exit. */
export function usePresenceMotion<T>(
  ref: RefObject<HTMLElement | null>,
  options: {
    readonly visible: boolean
    readonly enabled: boolean
    readonly resetKey: string
    readonly snapshot: T
    readonly exitDurationMs: number
    readonly transitionProperty: 'grid-template-rows' | 'opacity'
    readonly readLimit?: (element: HTMLElement) => string
  },
): PresenceResult<T> {
  const { visible, enabled, resetKey, snapshot, exitDurationMs, transitionProperty, readLimit } = options
  const lastVisibleRef = useRef<{ readonly snapshot: T; readonly limit: string } | undefined>(undefined)
  const enteredEpochRef = useRef(-1)

  const [state, setState] = useState<PresenceState<T>>(() => ({
    mounted: visible, phase: 'steady', epoch: 0, prevVisible: visible, prevResetKey: resetKey,
  }))

  let current = state
  if (resetKey !== state.prevResetKey) {
    current = { mounted: visible, phase: 'steady', epoch: state.epoch + 1, prevVisible: visible, prevResetKey: resetKey }
    setState(current)
  } else if (visible !== state.prevVisible) {
    const animate = enabled && canAnimate()
    if (visible) {
      const resurrect = state.mounted && state.phase === 'exit'
      current = {
        mounted: true,
        phase: !resurrect && animate ? 'enter' : 'steady',
        epoch: resurrect ? state.epoch : state.epoch + 1,
        prevVisible: true,
        prevResetKey: resetKey,
      }
    } else if (animate && lastVisibleRef.current !== undefined) {
      const limit = (readLimit && ref.current ? readLimit(ref.current) : '') || lastVisibleRef.current.limit
      current = {
        mounted: true,
        phase: 'exit',
        epoch: state.epoch,
        prevVisible: false,
        prevResetKey: resetKey,
        exiting: { snapshot: lastVisibleRef.current.snapshot, limit },
      }
    } else {
      current = { mounted: false, phase: 'steady', epoch: state.epoch, prevVisible: false, prevResetKey: resetKey }
    }
    setState(current)
  }

  const finishExit = useCallback(() => {
    setState(prev => prev.phase === 'exit' && !prev.prevVisible
      ? { ...prev, mounted: false, phase: 'steady', exiting: undefined }
      : prev)
  }, [])

  useLayoutEffect(() => {
    const el = ref.current
    if (visible) lastVisibleRef.current = { snapshot, limit: readLimit && el ? readLimit(el) : '' }
    if (current.phase !== 'enter' || !el || enteredEpochRef.current === current.epoch) return
    enteredEpochRef.current = current.epoch
    if (!canAnimate(el.ownerDocument)) return
    el.setAttribute('data-motion-instant', '')
    el.setAttribute('data-motion', 'enter')
    flushEnterStart([el], transitionProperty === 'grid-template-rows' ? 'gridTemplateRows' : 'opacity')
    el.removeAttribute('data-motion-instant')
    el.removeAttribute('data-motion')
  })

  useEffect(() => {
    if (current.phase !== 'exit') return
    const timer = setTimeout(finishExit, exitDurationMs + EXIT_FALLBACK_PAD_MS)
    const stopAbort = subscribeMotionAbort(ref.current?.ownerDocument, finishExit)
    return () => { clearTimeout(timer); stopAbort() }
  }, [current.phase, exitDurationMs, finishExit, ref])

  const onTransitionEnd = useCallback((e: TransitionEvent<HTMLElement>) => {
    if (current.phase === 'exit' && e.target === e.currentTarget && e.propertyName === transitionProperty) finishExit()
  }, [current.phase, finishExit, transitionProperty])

  const exiting = current.phase === 'exit' ? current.exiting : undefined
  return {
    mounted: current.mounted,
    exiting: exiting !== undefined,
    epoch: current.epoch,
    snapshot: exiting ? exiting.snapshot : snapshot,
    exitingLimit: exiting ? exiting.limit : '',
    onTransitionEnd,
  }
}
