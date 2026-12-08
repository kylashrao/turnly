export const languages = {
  en: 'English',
  es: 'Español',
  pt: 'Português',
  de: 'Deutsch',
  fr: 'Français',
  it: 'Italiano',
  ja: '日本語',
  ko: '한국어',
} as const

export type Language = keyof typeof languages

const keys = [
  'workspace', 'overview', 'settings', 'preview', 'setup', 'heading', 'intro',
  'waiting', 'serving', 'completed', 'queue', 'ticket', 'customer', 'status',
  'checkIn', 'scan', 'openPage', 'appearance', 'theme', 'dark', 'light', 'system',
  'brand', 'language', 'welcome', 'demoCheckIn', 'notFound', 'back',
] as const

type Translation<KeyTuple extends readonly string[]> = { [Index in keyof KeyTuple]: string }

const translations: Record<Language, Translation<typeof keys>> = {
  en: [
    'Workspace', 'Overview', 'Settings', 'Demo workspace', 'Supabase is not configured. Turnly is showing sample data.',
    'Queue overview', 'See who’s waiting and who’s being served.', 'Waiting', 'Being served', 'Completed',
    'Current queue', 'Ticket', 'Customer', 'Status', 'Customer check-in', 'Scan to open the customer check-in page.',
    'Open check-in page', 'Appearance and language', 'Theme', 'Dark', 'Light', 'System', 'Brand color', 'Language',
    'Welcome to Turnly', 'This demo page previews the customer check-in experience.', 'Page not found', 'Back to overview',
  ],
  es: [
    'Espacio de trabajo', 'Resumen', 'Configuración', 'Espacio de demostración', 'Supabase no está configurado. Turnly muestra datos de ejemplo.',
    'Resumen de la cola', 'Consulta quién espera y quién está siendo atendido.', 'En espera', 'En atención', 'Completado',
    'Cola actual', 'Turno', 'Cliente', 'Estado', 'Registro de clientes', 'Escanea para abrir la página de registro.',
    'Abrir página de registro', 'Apariencia e idioma', 'Tema', 'Oscuro', 'Claro', 'Sistema', 'Color de marca', 'Idioma',
    'Te damos la bienvenida a Turnly', 'Esta página de demostración muestra cómo se registran los clientes.', 'Página no encontrada', 'Volver al resumen',
  ],
  pt: [
    'Área de trabalho', 'Visão geral', 'Configurações', 'Área de demonstração', 'O Supabase não está configurado. O Turnly exibe dados de exemplo.',
    'Visão geral da fila', 'Veja quem está aguardando e quem está sendo atendido.', 'Aguardando', 'Em atendimento', 'Concluído',
    'Fila atual', 'Senha', 'Cliente', 'Status', 'Check-in de clientes', 'Escaneie para abrir a página de check-in.',
    'Abrir página de check-in', 'Aparência e idioma', 'Tema', 'Escuro', 'Claro', 'Sistema', 'Cor da marca', 'Idioma',
    'Boas-vindas ao Turnly', 'Esta página de demonstração mostra como funciona o check-in de clientes.', 'Página não encontrada', 'Voltar à visão geral',
  ],
  de: [
    'Arbeitsbereich', 'Übersicht', 'Einstellungen', 'Demo-Arbeitsbereich', 'Supabase ist nicht eingerichtet. Turnly zeigt Beispieldaten.',
    'Warteschlangenübersicht', 'Sehen Sie, wer wartet und wer gerade bedient wird.', 'Wartet', 'Wird bedient', 'Abgeschlossen',
    'Aktuelle Warteschlange', 'Ticket', 'Kunde', 'Status', 'Kundenanmeldung', 'Scannen, um die Anmeldeseite zu öffnen.',
    'Anmeldeseite öffnen', 'Darstellung und Sprache', 'Design', 'Dunkel', 'Hell', 'System', 'Markenfarbe', 'Sprache',
    'Willkommen bei Turnly', 'Diese Demoseite zeigt, wie sich Kunden anmelden.', 'Seite nicht gefunden', 'Zurück zur Übersicht',
  ],
  fr: [
    'Espace de travail', 'Vue d’ensemble', 'Paramètres', 'Espace de démonstration', 'Supabase n’est pas configuré. Turnly affiche des données d’exemple.',
    'Vue d’ensemble de la file', 'Voyez qui attend et qui est pris en charge.', 'En attente', 'En cours', 'Terminé',
    'File actuelle', 'Ticket', 'Client', 'Statut', 'Accueil des clients', 'Scannez pour ouvrir la page d’accueil des clients.',
    'Ouvrir la page d’accueil', 'Apparence et langue', 'Thème', 'Sombre', 'Clair', 'Système', 'Couleur de marque', 'Langue',
    'Bienvenue sur Turnly', 'Cette page de démonstration présente l’accueil des clients.', 'Page introuvable', 'Retour à la vue d’ensemble',
  ],
  it: [
    'Area di lavoro', 'Panoramica', 'Impostazioni', 'Area dimostrativa', 'Supabase non è configurato. Turnly mostra dati di esempio.',
    'Panoramica della coda', 'Scopri chi è in attesa e chi è in servizio.', 'In attesa', 'In servizio', 'Completato',
    'Coda attuale', 'Biglietto', 'Cliente', 'Stato', 'Accettazione clienti', 'Scansiona per aprire la pagina di accettazione.',
    'Apri la pagina di accettazione', 'Aspetto e lingua', 'Tema', 'Scuro', 'Chiaro', 'Sistema', 'Colore del marchio', 'Lingua',
    'Benvenuto su Turnly', 'Questa pagina dimostrativa mostra come funziona l’accettazione dei clienti.', 'Pagina non trovata', 'Torna alla panoramica',
  ],
  ja: [
    'ワークスペース', '概要', '設定', 'デモ用ワークスペース', 'Supabase が設定されていません。Turnly はサンプルデータを表示しています。',
    '順番待ちの概要', '待機中と対応中のお客様を確認できます。', '待機中', '対応中', '完了',
    '現在の順番待ち', '受付番号', 'お客様', 'ステータス', 'お客様の受付', 'スキャンして受付ページを開きます。',
    '受付ページを開く', '外観と言語', 'テーマ', 'ダーク', 'ライト', 'システム', 'ブランドカラー', '言語',
    'Turnly へようこそ', 'このデモページでは、お客様の受付画面を確認できます。', 'ページが見つかりません', '概要に戻る',
  ],
  ko: [
    '워크스페이스', '개요', '설정', '데모 워크스페이스', 'Supabase가 설정되지 않았습니다. Turnly에서 예시 데이터를 표시합니다.',
    '대기열 개요', '대기 중인 고객과 응대 중인 고객을 확인하세요.', '대기 중', '응대 중', '완료',
    '현재 대기열', '번호표', '고객', '상태', '고객 체크인', '스캔하여 체크인 페이지를 여세요.',
    '체크인 페이지 열기', '화면 및 언어', '테마', '다크', '라이트', '시스템', '브랜드 색상', '언어',
    'Turnly에 오신 것을 환영합니다', '이 데모 페이지에서 고객 체크인 화면을 미리 볼 수 있습니다.', '페이지를 찾을 수 없습니다', '개요로 돌아가기',
  ],
}

export function messagesFor(language: Language) {
  return Object.fromEntries(
    keys.map((key, index) => [key, translations[language][index]]),
  ) as Record<(typeof keys)[number], string>
}

export type Messages = ReturnType<typeof messagesFor>
