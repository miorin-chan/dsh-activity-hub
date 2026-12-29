import type {} from '@deepseek-ai/dsh-client-ui-slots'

export const APPROVAL_NS = 'dsh-activity-hub.approval'

export const APPROVAL_LABELS = {
  en: {
    inbox: 'Approvals', kindTag: 'Approval', allow: 'Allow once', reject: 'Reject', allowed: 'Allowed once', rejected: 'Rejected',
    closed: 'This request has ended or was withdrawn.',
    failed: 'Couldn’t submit your decision. Try again or open the original session.',
    close: 'Close', openSession: 'Open original session', details: 'Request details', raw: 'Raw request',
    justNow: 'Just now', minutes: '{count} min ago', hours: '{count} hr ago',
    review: 'Allow this action?', sending: 'Submitting…',
    unavailable: 'Open the original session to see the full action.',
  },
  zh: {
    inbox: '待审批', kindTag: '审批', allow: '允许一次', reject: '拒绝', allowed: '已允许一次', rejected: '已拒绝',
    closed: '请求已结束或撤回', failed: '未能提交，请重试或前往原会话',
    close: '关闭', openSession: '打开来源会话', details: '请求详情', raw: '原始请求',
    justNow: '刚刚', minutes: '{count} 分钟前', hours: '{count} 小时前',
    review: '是否允许本次操作？', sending: '正在提交',
    unavailable: '请在来源会话中查看完整操作',
  },
  ja: {
    inbox: '承認待ち', kindTag: '承認', allow: '1 回だけ許可', reject: '拒否', allowed: '1 回だけ許可済み', rejected: '拒否済み',
    closed: 'このリクエストは終了したか、取り下げられました。',
    failed: '送信できませんでした。もう一度試すか、元のセッションを開いてください。',
    close: '閉じる', openSession: '元のセッションを開く', details: 'リクエストの詳細', raw: '元のリクエスト',
    justNow: 'たった今', minutes: '{count} 分前', hours: '{count} 時間前',
    review: 'この操作を許可しますか？', sending: '送信中…',
    unavailable: '操作の全内容は元のセッションで確認してください。',
  },
  de: {
    inbox: 'Freigaben', kindTag: 'Freigabe', allow: 'Einmal zulassen', reject: 'Ablehnen', allowed: 'Einmal zugelassen', rejected: 'Abgelehnt',
    closed: 'Diese Anfrage ist abgeschlossen oder wurde zurückgezogen.',
    failed: 'Senden fehlgeschlagen. Versuchen Sie es erneut oder öffnen Sie die ursprüngliche Sitzung.',
    close: 'Schließen', openSession: 'Ursprüngliche Sitzung öffnen', details: 'Anfragedetails', raw: 'Rohdaten der Anfrage',
    justNow: 'Gerade eben', minutes: 'Vor {count} Min.', hours: 'Vor {count} Std.',
    review: 'Diese Aktion zulassen?', sending: 'Wird gesendet…',
    unavailable: 'Öffnen Sie die ursprüngliche Sitzung, um die vollständige Aktion zu sehen.',
  },
  es: {
    inbox: 'Aprobaciones', kindTag: 'Aprob.', allow: 'Permitir una vez', reject: 'Rechazar', allowed: 'Permitida una vez', rejected: 'Rechazada',
    closed: 'La solicitud ha finalizado o se ha retirado.',
    failed: 'No se pudo enviar la decisión. Vuelva a intentarlo o abra la sesión de origen.',
    close: 'Cerrar', openSession: 'Abrir sesión de origen', details: 'Detalles de la solicitud', raw: 'Solicitud original',
    justNow: 'Ahora mismo', minutes: 'Hace {count} min', hours: 'Hace {count} h',
    review: '¿Permitir esta acción?', sending: 'Enviando…',
    unavailable: 'Abra la sesión de origen para ver la acción completa.',
  },
  fr: {
    inbox: 'Approbations', kindTag: 'Approb.', allow: 'Autoriser une fois', reject: 'Rejeter', allowed: 'Autorisée une fois', rejected: 'Rejetée',
    closed: 'La demande est terminée ou a été retirée.',
    failed: 'Échec de l’envoi. Réessayez ou ouvrez la session d’origine.',
    close: 'Fermer', openSession: 'Ouvrir la session d’origine', details: 'Détails de la demande', raw: 'Demande brute',
    justNow: 'À l’instant', minutes: 'Il y a {count} min', hours: 'Il y a {count} h',
    review: 'Autoriser cette action ?', sending: 'Envoi en cours…',
    unavailable: 'Ouvrez la session d’origine pour voir l’action complète.',
  },
  pt: {
    inbox: 'Aprovações', kindTag: 'Aprov.', allow: 'Permitir uma vez', reject: 'Rejeitar', allowed: 'Permitida uma vez', rejected: 'Rejeitada',
    closed: 'A solicitação foi encerrada ou retirada.',
    failed: 'Não foi possível enviar a decisão. Tente de novo ou abra a sessão de origem.',
    close: 'Fechar', openSession: 'Abrir sessão de origem', details: 'Detalhes da solicitação', raw: 'Solicitação original',
    justNow: 'Agora mesmo', minutes: 'Há {count} min', hours: 'Há {count} h',
    review: 'Permitir esta ação?', sending: 'Enviando…',
    unavailable: 'Abra a sessão de origem para ver a ação completa.',
  },
  ru: {
    inbox: 'На одобрении', kindTag: 'Одобр.', allow: 'Разрешить один раз', reject: 'Отклонить', allowed: 'Разрешено один раз', rejected: 'Отклонено',
    closed: 'Запрос завершён или отозван.',
    failed: 'Не удалось отправить решение. Повторите попытку или откройте исходный сеанс.',
    close: 'Закрыть', openSession: 'Открыть исходный сеанс', details: 'Сведения о запросе', raw: 'Исходный запрос',
    justNow: 'Только что', minutes: '{count} мин назад', hours: '{count} ч назад',
    review: 'Разрешить это действие?', sending: 'Отправка…',
    unavailable: 'Откройте исходный сеанс, чтобы увидеть действие целиком.',
  },
} as const

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    [APPROVAL_NS]: keyof typeof APPROVAL_LABELS.en
  }
}
