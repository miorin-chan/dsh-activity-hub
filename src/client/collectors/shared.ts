export function disposeFork(fork: unknown): void {
  if (typeof fork === 'function') (fork as () => void)()
  else if (fork && typeof (fork as { dispose?: unknown }).dispose === 'function') {
    (fork as { dispose(): void }).dispose()
  }
}

export function createStateSource<T>(initial: T) {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => value,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    set(next: T) {
      if (Object.is(value, next)) return
      value = next
      for (const listener of listeners) listener()
    },
    dispose() {
      listeners.clear()
    },
  }
}
