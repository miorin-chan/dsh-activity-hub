import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client'
import { createProfilePreferences } from '@miorin/dsh-client-preferences/profile'
import {
  booleanPreferenceCodec,
  createKeyedPreferencesStore,
  resolveLocalStorage,
} from '@miorin/dsh-client-preferences/storage'

export const PREF_KEYS = {
  hideWhenEmpty: 'dsh.activity-hub.hide-when-empty.v1',
  defaultExpanded: 'dsh.activity-hub.default-expanded.v1',
} as const
const LEGACY_ATTENTION = 'dsh.activity-hub.auto-expand-attention.v1'

export interface HubProfile { autoExpandAttention: boolean }
export type PreferenceKey = keyof typeof PREF_KEYS | keyof HubProfile
export type PreferencesStore = ReturnType<typeof createPreferencesStore>

function readLegacy() {
  const raw = resolveLocalStorage()?.getItem(LEGACY_ATTENTION)
  if (raw === 'true' || raw === '1') return true
  if (raw === 'false' || raw === '0') return false
}

export function createPreferencesStore(form: ConfigForm<HubProfile>) {
  const profile = createProfilePreferences<HubProfile>(form, {
    autoExpandAttention: {
      defaultValue: true,
      validate: (value): value is boolean => typeof value === 'boolean',
      readLegacy,
      clearLegacy(value) {
        if (readLegacy() === value) resolveLocalStorage()?.removeItem?.(LEGACY_ATTENTION)
      },
    },
  })
  const local = createKeyedPreferencesStore<Record<keyof typeof PREF_KEYS, boolean>>({
    keys: PREF_KEYS,
    codecs: {
      hideWhenEmpty: booleanPreferenceCodec(false),
      defaultExpanded: booleanPreferenceCodec(true),
    },
    onWriteFailure: 'keep',
  })
  return {
    local, profile, form,
    dispose() {
      profile.dispose()
      local.dispose()
    },
  }
}
