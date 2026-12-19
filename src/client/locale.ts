import type {} from '@deepseek-ai/dsh-client-ui-slots'

export const NS = 'dsh-activity-hub'

export const LABELS = {
  en: {
    heading: 'Activity hub',
    empty: 'No activity',
    hideWhenEmpty: 'Hide when empty',
    hideWhenEmptyHint: 'Hide the empty section in the expanded sidebar. The rail keeps a button for on-demand sources.',
    expandByDefault: 'Expand by default',
    expandByDefaultHint: 'Start with Activity hub expanded when opening or reloading DSH.',
    autoExpandAttention: 'Auto-expand on attention items',
    autoExpandAttentionHint: 'Expand the list when a new approval or other action-required item arrives.',
    saveFailed: 'Could not save this preference in this browser.',
  },
  zh: {
    heading: '中控台',
    empty: '暂无动态',
    hideWhenEmpty: '无内容时隐藏',
    hideWhenEmptyHint: '侧栏展开时隐藏空的中控台。若有按需加载的来源，收起侧栏后仍保留入口。',
    expandByDefault: '默认展开',
    expandByDefaultHint: '打开或刷新页面时默认展开中控台列表；仅影响下次加载。',
    autoExpandAttention: '有待处理请求时自动展开',
    autoExpandAttentionHint: '收到新的待审批或其他需要确认的事项时自动展开列表；后台任务启动不会强行撑开。',
    saveFailed: '当前浏览器无法保存此偏好设置。',
  },
  ja: {
    heading: 'アクティビティハブ',
    empty: '項目なし',
    hideWhenEmpty: '空のときは非表示',
    hideWhenEmptyHint: '展開中のサイドバーでは空の一覧を隠します。必要時に読み込む項目がある場合、折りたたんでもボタンが残ります。',
    expandByDefault: '既定で展開',
    expandByDefaultHint: 'DSH を開いたときや再読み込み時にアクティビティハブを展開状態で開始します。',
    autoExpandAttention: '要対応の到着時に自動展開',
    autoExpandAttentionHint: '新しい承認待ちなどの対応が必要な項目が届いたときに自動で展開します。',
    saveFailed: 'このブラウザーに設定を保存できませんでした。',
  },
  de: {
    heading: 'Aktivitätszentrale',
    empty: 'Keine Einträge',
    hideWhenEmpty: 'Bei Leerstand ausblenden',
    hideWhenEmptyHint: 'Blendet den leeren Bereich in der offenen Seitenleiste aus. Für Quellen, die bei Bedarf laden, bleibt die Schaltfläche in der schmalen Leiste sichtbar.',
    expandByDefault: 'Standardmäßig ausgeklappt',
    expandByDefaultHint: 'Öffnet die Aktivitätszentrale beim Starten oder Neuladen direkt ausgeklappt.',
    autoExpandAttention: 'Bei Handlungsbedarf automatisch ausklappen',
    autoExpandAttentionHint: 'Klappt die Liste aus, sobald eine neue Freigabe oder Rückfrage eintrifft.',
    saveFailed: 'Diese Einstellung konnte in diesem Browser nicht gespeichert werden.',
  },
  es: {
    heading: 'Centro de actividad',
    empty: 'Sin actividad',
    hideWhenEmpty: 'Ocultar cuando esté vacío',
    hideWhenEmptyHint: 'Oculta la sección vacía en la barra lateral expandida. Al contraerla, se conserva el botón para las fuentes que se cargan bajo demanda.',
    expandByDefault: 'Expandir por defecto',
    expandByDefaultHint: 'Muestra el centro de actividad expandido al abrir o recargar DSH.',
    autoExpandAttention: 'Expandir ante elementos que requieren atención',
    autoExpandAttentionHint: 'Expande la lista cuando llega una nueva aprobación o solicitud pendiente.',
    saveFailed: 'No se pudo guardar esta preferencia en este navegador.',
  },
  fr: {
    heading: 'Centre d’activité',
    empty: 'Aucune activité',
    hideWhenEmpty: 'Masquer si vide',
    hideWhenEmptyHint: 'Masque la section vide dans la barre latérale déployée. La barre réduite conserve un bouton pour les sources chargées à la demande.',
    expandByDefault: 'Déplier par défaut',
    expandByDefaultHint: 'Ouvre le centre d’activité déplié lors du chargement ou de l’actualisation de DSH.',
    autoExpandAttention: 'Déplier lors d’une demande urgente',
    autoExpandAttentionHint: 'Déplie la liste dès qu’une nouvelle approbation ou demande d’action arrive.',
    saveFailed: 'Impossible d’enregistrer cette préférence dans ce navigateur.',
  },
  pt: {
    heading: 'Central de atividades',
    empty: 'Sem atividade',
    hideWhenEmpty: 'Ocultar quando vazio',
    hideWhenEmptyHint: 'Oculta a seção vazia na barra lateral expandida. A barra recolhida mantém o botão para fontes carregadas sob demanda.',
    expandByDefault: 'Expandir por padrão',
    expandByDefaultHint: 'Inicia a central de atividades expandida ao abrir ou recarregar o DSH.',
    autoExpandAttention: 'Expandir ao receber itens urgentes',
    autoExpandAttentionHint: 'Expande a lista quando chegar uma nova aprovação ou solicitação que exige ação.',
    saveFailed: 'Não foi possível salvar esta preferência neste navegador.',
  },
  ru: {
    heading: 'Центр активности',
    empty: 'Нет событий',
    hideWhenEmpty: 'Скрывать, когда пусто',
    hideWhenEmptyHint: 'Скрывает пустой раздел в развёрнутой панели. Для источников с загрузкой по запросу кнопка остаётся на свёрнутой панели.',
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
