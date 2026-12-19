import type {} from '@deepseek-ai/dsh-client-ui-slots'

export const NS = 'dsh-activity-hub'

export const LABELS = {
  en: {
    heading: 'Activity hub',
    empty: 'No pending items or active tasks.',
    hideWhenEmpty: 'Hide when empty',
    hideWhenEmptyHint: 'Hide the sidebar section when there are no pending items, active tasks, or status notices.',
    expandByDefault: 'Expand by default',
    expandByDefaultHint: 'Start with Activity hub expanded when opening or reloading DSH.',
    autoExpandAttention: 'Auto-expand on attention items',
    autoExpandAttentionHint: 'Expand the list when a new approval or other action-required item arrives.',
    saveFailed: 'Could not save this preference in this browser.',
  },
  zh: {
    heading: '中控台',
    empty: '当前没有待处理事项或运行中任务。',
    hideWhenEmpty: '无内容时隐藏',
    hideWhenEmptyHint: '没有待处理请求、运行中任务或状态提示时隐藏侧栏中控台，不占底栏空间。',
    expandByDefault: '默认展开',
    expandByDefaultHint: '打开或刷新页面时默认展开中控台列表；仅影响下次加载。',
    autoExpandAttention: '有待处理请求时自动展开',
    autoExpandAttentionHint: '收到新的待审批或其他需要确认的事项时自动展开列表；后台任务启动不会强行撑开。',
    saveFailed: '当前浏览器无法保存此偏好设置。',
  },
  ja: {
    heading: 'アクティビティハブ',
    empty: '保留中の項目や実行中のタスクはありません。',
    hideWhenEmpty: '空のときは非表示',
    hideWhenEmptyHint: '保留中の項目、実行中のタスク、状態通知がないときにサイドバー領域を非表示にします。',
    expandByDefault: '既定で展開',
    expandByDefaultHint: 'DSH を開いたときや再読み込み時にアクティビティハブを展開状態で開始します。',
    autoExpandAttention: '要対応の到着時に自動展開',
    autoExpandAttentionHint: '新しい承認待ちなどの対応が必要な項目が届いたときに自動で展開します。',
    saveFailed: 'このブラウザーに設定を保存できませんでした。',
  },
  de: {
    heading: 'Aktivitätszentrale',
    empty: 'Keine ausstehenden Einträge oder aktiven Aufgaben.',
    hideWhenEmpty: 'Bei Leerstand ausblenden',
    hideWhenEmptyHint: 'Blendet den Bereich aus, wenn weder offene Einträge noch aktive Aufgaben oder Hinweise vorliegen.',
    expandByDefault: 'Standardmäßig ausgeklappt',
    expandByDefaultHint: 'Öffnet die Aktivitätszentrale beim Starten oder Neuladen direkt ausgeklappt.',
    autoExpandAttention: 'Bei Handlungsbedarf automatisch ausklappen',
    autoExpandAttentionHint: 'Klappt die Liste aus, sobald eine neue Freigabe oder Rückfrage eintrifft.',
    saveFailed: 'Diese Einstellung konnte in diesem Browser nicht gespeichert werden.',
  },
  es: {
    heading: 'Centro de actividad',
    empty: 'No hay elementos pendientes ni tareas activas.',
    hideWhenEmpty: 'Ocultar cuando esté vacío',
    hideWhenEmptyHint: 'Oculta la sección lateral cuando no haya solicitudes pendientes, tareas activas ni avisos.',
    expandByDefault: 'Expandir por defecto',
    expandByDefaultHint: 'Muestra el centro de actividad expandido al abrir o recargar DSH.',
    autoExpandAttention: 'Expandir ante elementos que requieren atención',
    autoExpandAttentionHint: 'Expande la lista cuando llega una nueva aprobación o solicitud pendiente.',
    saveFailed: 'No se pudo guardar esta preferencia en este navegador.',
  },
  fr: {
    heading: 'Centre d’activité',
    empty: 'Aucun élément en attente ni tâche active.',
    hideWhenEmpty: 'Masquer si vide',
    hideWhenEmptyHint: 'Masque la section latérale lorsqu’il n’y a ni demande en attente, ni tâche active, ni avis.',
    expandByDefault: 'Déplier par défaut',
    expandByDefaultHint: 'Ouvre le centre d’activité déplié lors du chargement ou de l’actualisation de DSH.',
    autoExpandAttention: 'Déplier lors d’une demande urgente',
    autoExpandAttentionHint: 'Déplie la liste dès qu’une nouvelle approbation ou demande d’action arrive.',
    saveFailed: 'Impossible d’enregistrer cette préférence dans ce navigateur.',
  },
  pt: {
    heading: 'Central de atividades',
    empty: 'Nenhum item pendente ou tarefa ativa.',
    hideWhenEmpty: 'Ocultar quando vazio',
    hideWhenEmptyHint: 'Oculta a seção lateral quando não houver itens pendentes, tarefas ativas ou avisos.',
    expandByDefault: 'Expandir por padrão',
    expandByDefaultHint: 'Inicia a central de atividades expandida ao abrir ou recarregar o DSH.',
    autoExpandAttention: 'Expandir ao receber itens urgentes',
    autoExpandAttentionHint: 'Expande a lista quando chegar uma nova aprovação ou solicitação que exige ação.',
    saveFailed: 'Não foi possível salvar esta preferência neste navegador.',
  },
  ru: {
    heading: 'Центр активности',
    empty: 'Нет ожидающих действий или активных задач.',
    hideWhenEmpty: 'Скрывать, когда пусто',
    hideWhenEmptyHint: 'Скрывает раздел в боковой панели, пока нет ожидающих запросов, активных задач и уведомлений.',
    expandByDefault: 'Разворачивать по умолчанию',
    expandByDefaultHint: 'Открывать центр активности развёрнутым при запуске или обновлении DSH.',
    autoExpandAttention: 'Разворачивать при срочных запросах',
    autoExpandAttentionHint: 'Автоматически разворачивает список при поступлении нового запроса на одобрение.',
    saveFailed: 'Не удалось сохранить эту настройку в текущем браузере.',
  },
} as const

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    [NS]: keyof typeof LABELS.en
  }
}
