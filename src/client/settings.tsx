import { useId, useState, useSyncExternalStore } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import {
  IconClockOutlineMedium,
  IconEyeOffOutlineMedium,
  IconPanelLeftOutlineMedium,
  Switch,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { KnobRow, KnobsPanel } from '@miorin/dsh-plugin-knobs-ui'
import { NS } from './locale.js'
import type { PreferenceKey, PreferencesStore } from './preferences.js'

const CONFIG_SLOT = 'plugins.bundle.config'
const PACKAGE_NAME = `@miorin/${NS}`

function HubSettings({ t, store }: PropsLocale<typeof NS> & { store: PreferencesStore }) {
  const prefs = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const [failedKey, setFailedKey] = useState<PreferenceKey | null>(null)
  const hideId = useId()
  const expandId = useId()
  const attentionId = useId()

  const toggle = (key: PreferenceKey, next: boolean): void => {
    if (store.set(key, next)) setFailedKey(current => current === key ? null : current)
    else setFailedKey(key)
  }

  return <KnobsPanel scope={PACKAGE_NAME} heading={t('heading')}>
    <KnobRow
      data-dsh-hub-hide-empty=""
      icon={<IconEyeOffOutlineMedium size={16} />}
      title={t('hideWhenEmpty')}
      onTitleClick={() => toggle('hideWhenEmpty', !prefs.hideWhenEmpty)}
      description={t('hideWhenEmptyHint')}
      descriptionId={hideId}
      feedback={failedKey === 'hideWhenEmpty' ? { text: t('saveFailed'), tone: 'alert' } : undefined}
      control={<Switch
        label={`${t('heading')} · ${t('hideWhenEmpty')}`}
        checked={prefs.hideWhenEmpty}
        onChange={next => toggle('hideWhenEmpty', next)}
        describedBy={hideId}
      />}
    />
    <KnobRow
      data-dsh-hub-default-expanded=""
      icon={<IconPanelLeftOutlineMedium size={16} />}
      title={t('expandByDefault')}
      onTitleClick={() => toggle('defaultExpanded', !prefs.defaultExpanded)}
      description={t('expandByDefaultHint')}
      descriptionId={expandId}
      feedback={failedKey === 'defaultExpanded' ? { text: t('saveFailed'), tone: 'alert' } : undefined}
      control={<Switch
        label={`${t('heading')} · ${t('expandByDefault')}`}
        checked={prefs.defaultExpanded}
        onChange={next => toggle('defaultExpanded', next)}
        describedBy={expandId}
      />}
    />
    <KnobRow
      data-dsh-hub-auto-attention=""
      icon={<IconClockOutlineMedium size={16} />}
      title={t('autoExpandAttention')}
      onTitleClick={() => toggle('autoExpandAttention', !prefs.autoExpandAttention)}
      description={t('autoExpandAttentionHint')}
      descriptionId={attentionId}
      feedback={failedKey === 'autoExpandAttention' ? { text: t('saveFailed'), tone: 'alert' } : undefined}
      control={<Switch
        label={`${t('heading')} · ${t('autoExpandAttention')}`}
        checked={prefs.autoExpandAttention}
        onChange={next => toggle('autoExpandAttention', next)}
        describedBy={attentionId}
      />}
    />
  </KnobsPanel>
}

export function registerSettings(ctx: Context, store: PreferencesStore): void {
  ctx.effect(() => ctx.slots.inject(CONFIG_SLOT, () => ctx.slots.register({
    name: CONFIG_SLOT,
    key: PACKAGE_NAME,
    locale: NS,
  }, ({ view, t }) => view === 'page' ? <HubSettings t={t} store={store} /> : null)))
}
