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
import { KnobRow, KnobsPanel, knobsFeedbackKey, knobsFeedbackTone, useKnobSave } from '@miorin/dsh-plugin-knobs-ui'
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
  const { local, profile, form } = store
  const prefs = useSyncExternalStore(local.subscribe, local.getSnapshot)
  const { autoExpandAttention } = useSyncExternalStore(profile.subscribe, profile.getSnapshot)
  const status = useSyncExternalStore(fn => form.subscribe(fn), () => form.getSnapshot().status)
  const save = useKnobSave<boolean>(next => profile.set('autoExpandAttention', next))
  const blocked = !profile.isWritable() || save.pending !== undefined
  const [failedKey, setFailedKey] = useState<PreferenceKey | null>(null)
  const id = useId()
  const heading = t('heading')

  const toggle = (key: PreferenceKey, next: boolean): void => {
    if (key === 'autoExpandAttention') {
      if (!blocked) void save.commit(next)
    } else if (local.set(key, next)) setFailedKey(current => current === key ? null : current)
    else setFailedKey(key)
  }

  return <KnobsPanel scope={PACKAGE_NAME} heading={heading}>
    {SETTINGS.map(({ key, label, Icon, marker }) => {
      const title = t(label)
      const descriptionId = `${id}-${key}`
      const shared = key === 'autoExpandAttention'
      const checked = shared ? autoExpandAttention : prefs[key]
      const disabled = shared && blocked
      const feedback = knobsFeedbackKey({
        status: shared ? (status === 'unavailable' || profile.isReady() ? status : 'loading') : 'ready',
        writable: !shared || profile.isWritable(),
        saving: shared && save.pending !== undefined,
        failed: shared ? save.failed : failedKey === key,
      })
      const hint = t(`${label}Hint`)
      return <KnobRow
        key={key}
        {...{ [`data-dsh-hub-${marker}`]: '' }}
        icon={<Icon size={16} />}
        title={title}
        onTitleClick={disabled ? undefined : () => toggle(key, !checked)}
        description={shared ? hint : `${hint} ${t('localOnly')}`}
        descriptionId={descriptionId}
        feedback={feedback && { text: t(feedback), tone: knobsFeedbackTone(feedback) }}
        control={<Switch
          label={`${heading} · ${title}`}
          checked={checked}
          disabled={disabled}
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
