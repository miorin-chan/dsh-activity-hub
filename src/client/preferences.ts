import type { ReadableSource } from './protocol.js'

export const PREF_KEYS = {
  hideWhenEmpty: 'dsh.activity-hub.hide-when-empty.v1',
  defaultExpanded: 'dsh.activity-hub.default-expanded.v1',
  autoExpandAttention: 'dsh.activity-hub.auto-expand-attention.v1',
} as const

export interface HubPreferences {
  readonly hideWhenEmpty: boolean
  readonly defaultExpanded: boolean
  readonly autoExpandAttention: boolean
}

export type PreferenceKey = keyof HubPreferences

const DEFAULTS: HubPreferences = {
  hideWhenEmpty: true,
  defaultExpanded: false,
  autoExpandAttention: true,
}

function readBoolean(key: string, fallback: boolean): boolean {
  try {
    const raw = window.localStorage.getItem(key)
    if (raw === 'true') return true
    if (raw === 'false') return false
    return fallback
  } catch {
    return fallback
  }
}

export function readPreferences(): HubPreferences {
  return {
    hideWhenEmpty: readBoolean(PREF_KEYS.hideWhenEmpty, DEFAULTS.hideWhenEmpty),
    defaultExpanded: readBoolean(PREF_KEYS.defaultExpanded, DEFAULTS.defaultExpanded),
    autoExpandAttention: readBoolean(PREF_KEYS.autoExpandAttention, DEFAULTS.autoExpandAttention),
  }
}

export interface PreferencesStore extends ReadableSource<HubPreferences> {
  set(key: PreferenceKey, value: boolean): boolean
  dispose(): void
}

export function createPreferencesStore(): PreferencesStore {
  let snapshot = readPreferences()
  const listeners = new Set<() => void>()

  const notify = (): void => {
    for (const listener of listeners) listener()
  }

  const onStorage = (event: StorageEvent): void => {
    if (event.key !== null && !Object.values(PREF_KEYS).includes(event.key as typeof PREF_KEYS[PreferenceKey])) {
      return
    }
    const next = readPreferences()
    if (
      next.hideWhenEmpty === snapshot.hideWhenEmpty
      && next.defaultExpanded === snapshot.defaultExpanded
      && next.autoExpandAttention === snapshot.autoExpandAttention
    ) {
      return
    }
    snapshot = next
    notify()
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('storage', onStorage)
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    set(key, value) {
      try {
        window.localStorage.setItem(PREF_KEYS[key], String(value))
      } catch {
        return false
      }
      if (snapshot[key] !== value) {
        snapshot = { ...snapshot, [key]: value }
        notify()
      }
      return true
    },
    dispose() {
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('storage', onStorage)
      }
      listeners.clear()
    },
  }
}
