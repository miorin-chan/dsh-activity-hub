import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '@deepseek-ai/dsh-api-workspace-controller/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import { subscribeSse, type SseSubscription } from '@miorin/dsh-http-bridge/client'
import { JOBS_PATH, parseActiveJobs, type ActiveJob } from '../../lib/jobs.js'
import type { PluginContext } from '../index.js'
import type { ActivityItem, ActivitySourceStatus, ReadableSource, SidebarActivityHubV1 } from '../protocol.js'
import { createStateSource, disposeFork } from './shared.js'

export const JOBS_NS = 'dsh-activity-hub.jobs'
type JobsContext = PluginContext & Pick<Context, 'sessions' | 'workspaces' | 'uiWorkspace'>

export const JOBS_SOURCE_ID = 'dsh-activity-hub.background-jobs'

export const JOBS_LABELS = {
  en: {
    loading: 'Loading background jobs…',
    heading: 'Background jobs', kindTag: 'Job', unavailable: 'Job list unavailable',
    running: 'Running', stopping: 'Stopping', unowned: 'Shared job',
  },
  zh: {
    loading: '正在获取后台任务…',
    heading: '后台任务', kindTag: '后台', unavailable: '暂时无法读取后台任务',
    running: '运行中', stopping: '正在停止', unowned: '共享任务',
  },
  ja: {
    loading: 'バックグラウンドタスクを読み込み中…',
    heading: 'バックグラウンドタスク', kindTag: 'ジョブ', unavailable: 'タスク一覧を取得できません',
    running: '実行中', stopping: '停止中', unowned: '共有タスク',
  },
  de: {
    loading: 'Hintergrundaufgaben werden geladen…',
    heading: 'Hintergrundaufgaben', kindTag: 'Job', unavailable: 'Aufgabenliste nicht verfügbar',
    running: 'Läuft', stopping: 'Wird gestoppt', unowned: 'Geteilte Aufgabe',
  },
  es: {
    loading: 'Cargando tareas en segundo plano…',
    heading: 'Tareas en segundo plano', kindTag: 'Tarea', unavailable: 'Lista de tareas no disponible',
    running: 'En ejecución', stopping: 'Deteniendo', unowned: 'Tarea compartida',
  },
  fr: {
    loading: 'Chargement des tâches en arrière-plan…',
    heading: 'Tâches en arrière-plan', kindTag: 'Tâche', unavailable: 'Liste des tâches indisponible',
    running: 'En cours', stopping: 'Arrêt en cours', unowned: 'Tâche partagée',
  },
  pt: {
    loading: 'Carregando tarefas em segundo plano…',
    heading: 'Tarefas em segundo plano', kindTag: 'Tarefa', unavailable: 'Lista de tarefas indisponível',
    running: 'Em execução', stopping: 'Interrompendo', unowned: 'Tarefa compartilhada',
  },
  ru: {
    loading: 'Загрузка фоновых задач…',
    heading: 'Фоновые задачи', kindTag: 'Задача', unavailable: 'Список задач недоступен',
    running: 'Выполняется', stopping: 'Останавливается', unowned: 'Общая задача',
  },
} as const

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    [JOBS_NS]: keyof typeof JOBS_LABELS.en
  }
}

function createJobsBridge(ctx: JobsContext, hub: SidebarActivityHubV1) {
  const items = createStateSource<readonly ActivityItem[]>([])
  const status = createStateSource<ActivitySourceStatus>({ phase: 'ready' })
  let jobs: readonly ActiveJob[] = []
  let source: SseSubscription | undefined
  let phase: ActivitySourceStatus['phase'] = 'ready'

  const project = (): void => {
    const t = ctx.locale.bind(JOBS_NS)
    const sessions = ctx.sessions.list.getSnapshot()
    const workspaces = ctx.workspaces.list.getSnapshot()

    // Report a loss of freshness before clearing rows. Only confirm readiness after publishing the snapshot.
    if (phase !== 'ready') status.set({ phase, message: t(phase) })
    items.set(jobs.map((job): ActivityItem => {
      const owner = job.owner
      const sessionTitle = owner === undefined ? undefined : sessions.byId[owner]?.displayTitle
      const archived = owner !== undefined && workspaces.archivedSessionIds.includes(owner)
      const title = job.label.trim() || job.id
      const subtitle = owner === undefined ? t('unowned') : sessionTitle ?? owner
      const interactive = owner !== undefined && Boolean(sessionTitle) && !archived
      const stopping = job.status === 'stopping'
      return {
        id: job.id,
        title,
        kindLabel: t('kindTag'),
        subtitle,
        meta: t(job.status),
        urgency: stopping ? 'warning' : 'active',
        tone: stopping ? 'warn' : 'business',
        timestamp: job.startedAt,
        interactive,
        tooltip: `${title}\n${subtitle}`,
      }
    }))

    if (phase === 'ready' && status.getSnapshot().phase !== phase) status.set({ phase })
  }

  const closeStream = (): void => {
    if (source !== undefined) {
      source.close()
      source = undefined
    }
    jobs = []
    phase = 'ready'
    project()
  }

  const openStream = (): void => {
    if (source) return
    phase = 'loading'
    project()
    const unavailable = (): void => {
      if (source !== stream || phase === 'unavailable') return
      jobs = []
      phase = 'unavailable'
      project()
    }
    const stream = subscribeSse(JOBS_PATH, {
      onEvent(event) {
        if (source !== stream) return
        const parsed = parseActiveJobs(event.data)
        jobs = parsed ?? []
        phase = parsed ? 'ready' : 'unavailable'
        project()
      },
      onError: unavailable,
      onStateChange(state) {
        // A clean EOF starts a reconnect without firing onError.
        if (state === 'reconnecting') unavailable()
      },
    })
    source = stream
  }

  const syncSurface = (): void => {
    if (hub.surface.getSnapshot().listVisible) openStream()
    else closeStream()
  }

  const unsubSurface = hub.surface.subscribe(syncSurface)
  const unsubSessions = ctx.sessions.list.subscribe(project)
  const unsubWorkspaces = ctx.workspaces.list.subscribe(project)
  const unsubLocale = ctx.locale.subscribe(project)
  syncSurface()

  return {
    items: items as ReadableSource<readonly ActivityItem[]>,
    status: status as ReadableSource<ActivitySourceStatus>,
    activate(itemId: string, closePopover: () => void) {
      const job = jobs.find(entry => entry.id === itemId)
      const owner = job?.owner
      if (!owner) return
      const sessionTitle = ctx.sessions.list.getSnapshot().byId[owner]?.displayTitle
      const archived = ctx.workspaces.list.getSnapshot().archivedSessionIds.includes(owner)
      if (!sessionTitle || archived) return
      closePopover()
      ctx.uiWorkspace.openSession(owner)
    },
    dispose() {
      closeStream()
      unsubSurface()
      unsubSessions()
      unsubWorkspaces()
      unsubLocale()
      items.dispose()
      status.dispose()
    },
  }
}

export function mountBackgroundJobs(ctx: Pick<Context, 'inject'>, hub: SidebarActivityHubV1): () => void {
  const fork = ctx.inject(['sessions', 'workspaces', 'uiWorkspace'], (scope: JobsContext) => {
    scope.effect(() => scope.locale.register(JOBS_NS, JOBS_LABELS), `${JOBS_NS}: locale`)
    scope.effect(() => {
      const bridge = createJobsBridge(scope, hub)
      const unregister = hub.registerSource({
        id: JOBS_SOURCE_ID,
        order: 20,
        subscribeWhen: 'surface-visible',
        items: bridge.items,
        status: bridge.status,
        onActivate(itemId, { closePopover }) {
          bridge.activate(itemId, closePopover)
        },
      })
      return () => {
        unregister()
        bridge.dispose()
      }
    }, `${JOBS_NS}: source`)
  })
  return () => disposeFork(fork)
}
