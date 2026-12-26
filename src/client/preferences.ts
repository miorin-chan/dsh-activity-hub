import {
  booleanPreferenceCodec,
  createKeyedPreferencesStore,
  resolveLocalStorage,
} from '@miorin/dsh-client-preferences/storage'
import type { ReadableSource } from './protocol.js'

export const PREF_KEYS = {
  hideWhenEmpty: 'dsh.activity-hub.hide-when-empty.v1',
  defaultExpanded: 'dsh.activity-hub.default-expanded.v1',
  autoExpandAttention: 'dsh.activity-hub.auto-expand-attention.v1',
} as const

export type PreferenceKey = keyof typeof PREF_KEYS
export type HubPreferences = Readonly<Record<PreferenceKey, boolean>>

const DEFAULTS: HubPreferences = {
  hideWhenEmpty: false,
  defaultExpanded: true,
  autoExpandAttention: true,
}

const CODECS = {
  hideWhenEmpty: booleanPreferenceCodec(DEFAULTS.hideWhenEmpty),
  defaultExpanded: booleanPreferenceCodec(DEFAULTS.defaultExpanded),
  autoExpandAttention: booleanPreferenceCodec(DEFAULTS.autoExpandAttention),
} as const

export function readPreferences(): HubPreferences {
  const storage = resolveLocalStorage()
  const read = (key: PreferenceKey): boolean => {
    try {
      return CODECS[key].parse(storage?.getItem(PREF_KEYS[key]) ?? null)
    } catch {
      return DEFAULTS[key]
    }
  }
  return {
    hideWhenEmpty: read('hideWhenEmpty'),
    defaultExpanded: read('defaultExpanded'),
    autoExpandAttention: read('autoExpandAttention'),
  }
}

export interface PreferencesStore extends ReadableSource<HubPreferences> {
  set(key: PreferenceKey, value: boolean): boolean
  dispose(): void
}

export function createPreferencesStore(): PreferencesStore {
  return createKeyedPreferencesStore<Record<PreferenceKey, boolean>>({
    keys: PREF_KEYS,
    codecs: CODECS,
    onWriteFailure: 'keep',
  })
}
