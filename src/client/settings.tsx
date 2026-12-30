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

const SETTINGS = [
  { key: 'hideWhenEmpty', label: 'hideWhenEmpty', Icon: IconEyeOffOutlineMedium, marker: 'hide-empty' },
  { key: 'defaultExpanded', label: 'expandByDefault', Icon: IconPanelLeftOutlineMedium, marker: 'default-expanded' },
  { key: 'autoExpandAttention', label: 'autoExpandAttention', Icon: IconClockOutlineMedium, marker: 'auto-attention' },
] as const

function HubSettings({ t, store }: PropsLocale<typeof NS> & { store: PreferencesStore }) {
  const prefs = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const [failedKey, setFailedKey] = useState<PreferenceKey | null>(null)
  const id = useId()
  const heading = t('heading')

  const toggle = (key: PreferenceKey, next: boolean): void => {
    if (store.set(key, next)) setFailedKey(current => current === key ? null : current)
    else setFailedKey(key)
  }

  return <KnobsPanel scope={PACKAGE_NAME} heading={heading} note={t('localOnly')}>
    {SETTINGS.map(({ key, label, Icon, marker }) => {
      const title = t(label)
      const descriptionId = `${id}-${key}`
      return <KnobRow
        key={key}
        {...{ [`data-dsh-hub-${marker}`]: '' }}
        icon={<Icon size={16} />}
        title={title}
        onTitleClick={() => toggle(key, !prefs[key])}
        description={t(`${label}Hint`)}
        descriptionId={descriptionId}
        feedback={failedKey === key ? { text: t('saveFailed'), tone: 'alert' } : undefined}
        control={<Switch
          label={`${heading} · ${title}`}
          checked={prefs[key]}
          onChange={next => toggle(key, next)}
          describedBy={descriptionId}
        />}
      />
    })}
  </KnobsPanel>
}

export function registerSettings(ctx: Pick<Context, 'effect' | 'slots'>, store: PreferencesStore): void {
  ctx.effect(() => ctx.slots.inject(CONFIG_SLOT, () => ctx.slots.register({
    name: CONFIG_SLOT,
    key: PACKAGE_NAME,
    locale: NS,
  }, ({ view, t }) => view === 'page' ? <HubSettings t={t} store={store} /> : null)))
}
