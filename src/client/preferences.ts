import type { ReadableSource } from './protocol.js'

export const PREF_KEYS = {
  hideWhenEmpty: 'dsh.activity-hub.hide-when-empty.v1',
  defaultExpanded: 'dsh.activity-hub.default-expanded.v1',
  autoExpandAttention: 'dsh.activity-hub.auto-expand-attention.v1',
} as const

export type PreferenceKey = keyof typeof PREF_KEYS
export type HubPreferences = Readonly<Record<PreferenceKey, boolean>>
const STORAGE_KEYS = new Set<string>(Object.values(PREF_KEYS))

const DEFAULTS: HubPreferences = {
  hideWhenEmpty: false,
  defaultExpanded: true,
  autoExpandAttention: true,
}

function readBoolean(key: PreferenceKey): boolean {
  try {
    const raw = window.localStorage.getItem(PREF_KEYS[key])
    if (raw === 'true') return true
    if (raw === 'false') return false
  } catch { /* Storage may be disabled. */ }
  return DEFAULTS[key]
}

export function readPreferences(): HubPreferences {
  return {
    hideWhenEmpty: readBoolean('hideWhenEmpty'),
    defaultExpanded: readBoolean('defaultExpanded'),
    autoExpandAttention: readBoolean('autoExpandAttention'),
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
    if (event.key !== null && !STORAGE_KEYS.has(event.key)) return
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

  globalThis.window?.addEventListener?.('storage', onStorage)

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
      globalThis.window?.removeEventListener?.('storage', onStorage)
      listeners.clear()
    },
  }
}
