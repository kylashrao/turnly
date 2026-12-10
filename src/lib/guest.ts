import type { Language } from './localization'

export type GuestList = { id: string; name: string; kind: 'queue' | 'reservation' | 'pickup' | 'guest'; wait: number }
export type GuestService = { id: string; name: string; duration: number | null }
export type DisplayEntry = { number: number; name: string; area?: string | null }
export interface GuestLocation {
  id: string
  business: string
  business_slug: string
  slug: string
  name: string
  address?: string | null
  city?: string | null
  timezone: string
  logo?: string | null
  brand_color?: string | null
  website?: string | null
  menu?: string | null
  welcome?: string | null
  heading?: string | null
  full?: boolean
  lists?: GuestList[]
  services?: GuestService[]
  wait?: number
  calling?: DisplayEntry | null
  next?: DisplayEntry[]
}

export interface GuestTicket {
  location: GuestLocation
  number: number
  status: string
  ahead: number
  initial_ahead: number
  wait: number
  list: string
  scheduled?: string | null
  notifications?: string[]
}

export function joinPath(business: string, location: string) {
  return '/join/' + encodeURIComponent(business) + '/' + encodeURIComponent(location)
}

export function safeUrl(value: string | null | undefined, image = false) {
  if (!value) return undefined
  if (image && /^data:image\/(png|jpeg|webp|gif);base64,[a-z\d+/]+=*$/i.test(value)) return value
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href
  } catch {
    return undefined
  }
}

export function brandStyle(brand: string | null | undefined) {
  if (!brand || !/^#[a-f\d]{6}$/i.test(brand)) return undefined
  const rgb = [1, 3, 5].map(offset => {
    const channel = Number.parseInt(brand.slice(offset, offset + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  const luminance = rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722
  return { '--guest-brand': brand, '--guest-brand-ink': luminance > .179 ? '#000' : '#fff' }
}

const keys = [
  'checkin', 'welcome', 'queue', 'reservation', 'pickup', 'guest', 'menu', 'website', 'maps',
  'name', 'phone', 'countryCode', 'email', 'party', 'service', 'optional', 'noPreference', 'appointment', 'continue',
  'wait', 'minutes', 'ticket', 'ahead', 'turn', 'counter', 'keepOpen', 'notify', 'leave', 'confirmLeave', 'stay',
  'left', 'complete', 'nowCalling', 'next', 'scan', 'full', 'unavailable', 'loading', 'error', 'startAgain', 'back',
  'enableSound', 'soundUnavailable',
] as const

type Translation<T extends readonly string[]> = { [I in keyof T]: string }
const translations: Record<Language, Translation<typeof keys>> = {
  en: ['Check in', 'Welcome', 'Join a queue', 'Make an appointment', 'Pickup orders', 'Guest list', 'View Menu', 'Website', 'Google Maps', 'Full name', 'Phone', 'Country code', 'Email', 'Party size', 'Service / Area', 'Optional', 'No preference', 'Appointment time', 'Continue', 'Estimated wait', 'min', 'Your ticket', 'Numbers ahead of you', 'It’s your turn!', 'Please head to the counter.', 'Keep this pass open to see when it’s your turn.', 'We will notify you by {channels} when it’s your turn.', 'Leave the queue', 'Leave this queue? Your place will be released.', 'Stay in queue', 'You left the queue.', 'Your visit is complete.', 'Now calling', 'Next in line', 'Scan to check in', 'Check-in is paused. Please speak to the front desk.', 'This page is currently unavailable.', 'Loading…', 'We couldn’t complete that request. Please try again.', 'Start again', 'Back', 'Tap to enable sound', 'Sound unavailable. Watch this pass for your turn.'],
  es: ['Registrarse', 'Bienvenido', 'Unirse a una fila', 'Pedir cita', 'Recogida de pedidos', 'Lista de invitados', 'Ver menú', 'Sitio web', 'Google Maps', 'Nombre completo', 'Teléfono', 'Código de país', 'Correo electrónico', 'Tamaño del grupo', 'Servicio / Zona', 'Opcional', 'Sin preferencia', 'Hora de la cita', 'Continuar', 'Espera estimada', 'min', 'Tu turno', 'Turnos por delante', '¡Es tu turno!', 'Dirígete al mostrador.', 'Deja este pase abierto para ver cuándo te toca.', 'Te avisaremos por {channels} cuando sea tu turno.', 'Salir de la fila', '¿Salir de la fila? Perderás tu lugar.', 'Seguir en la fila', 'Has salido de la fila.', 'Tu visita ha terminado.', 'Llamando ahora', 'Los siguientes', 'Escanea para registrarte', 'El registro está en pausa. Consulta en recepción.', 'Esta página no está disponible.', 'Cargando…', 'No pudimos completar la solicitud. Inténtalo de nuevo.', 'Empezar de nuevo', 'Atrás', 'Toca para activar el sonido', 'Sonido no disponible. Consulta este pase para ver tu turno.'],
  pt: ['Fazer check-in', 'Bem-vindo', 'Entrar na fila', 'Agendar horário', 'Retirada de pedidos', 'Lista de convidados', 'Ver cardápio', 'Site', 'Google Maps', 'Nome completo', 'Telefone', 'Código do país', 'E-mail', 'Tamanho do grupo', 'Serviço / Área', 'Opcional', 'Sem preferência', 'Horário', 'Continuar', 'Espera estimada', 'min', 'Sua senha', 'Senhas à sua frente', 'É a sua vez!', 'Dirija-se ao balcão.', 'Mantenha este passe aberto para saber quando for sua vez.', 'Avisaremos por {channels} quando chegar sua vez.', 'Sair da fila', 'Sair da fila? Você perderá sua posição.', 'Continuar na fila', 'Você saiu da fila.', 'Sua visita foi concluída.', 'Chamando agora', 'Próximos da fila', 'Escaneie para fazer check-in', 'O check-in está pausado. Fale com a recepção.', 'Esta página está indisponível.', 'Carregando…', 'Não foi possível concluir a solicitação. Tente novamente.', 'Começar de novo', 'Voltar', 'Toque para ativar o som', 'Som indisponível. Acompanhe sua vez neste passe.'],
  de: ['Anmelden', 'Willkommen', 'In die Warteschlange', 'Termin buchen', 'Bestellungen abholen', 'Gästeliste', 'Speisekarte', 'Website', 'Google Maps', 'Vollständiger Name', 'Telefon', 'Ländervorwahl', 'E-Mail', 'Gruppengröße', 'Service / Bereich', 'Optional', 'Keine Präferenz', 'Terminzeit', 'Weiter', 'Geschätzte Wartezeit', 'Min.', 'Ihr Ticket', 'Nummern vor Ihnen', 'Sie sind dran!', 'Bitte kommen Sie zum Schalter.', 'Lassen Sie diesen Pass geöffnet, um Ihren Aufruf zu sehen.', 'Wir benachrichtigen Sie per {channels}, sobald Sie dran sind.', 'Warteschlange verlassen', 'Warteschlange verlassen? Ihr Platz wird freigegeben.', 'In der Warteschlange bleiben', 'Sie haben die Warteschlange verlassen.', 'Ihr Besuch ist abgeschlossen.', 'Aktueller Aufruf', 'Als Nächstes', 'Zum Anmelden scannen', 'Die Anmeldung ist pausiert. Bitte wenden Sie sich an den Empfang.', 'Diese Seite ist derzeit nicht verfügbar.', 'Wird geladen…', 'Die Anfrage konnte nicht abgeschlossen werden. Bitte erneut versuchen.', 'Neu starten', 'Zurück', 'Tippen, um den Ton zu aktivieren', 'Ton nicht verfügbar. Achten Sie auf den Aufruf auf diesem Pass.'],
  fr: ['S’enregistrer', 'Bienvenue', 'Rejoindre une file', 'Prendre rendez-vous', 'Retrait de commandes', 'Liste d’invités', 'Voir le menu', 'Site web', 'Google Maps', 'Nom complet', 'Téléphone', 'Indicatif', 'E-mail', 'Taille du groupe', 'Service / Zone', 'Facultatif', 'Sans préférence', 'Heure du rendez-vous', 'Continuer', 'Attente estimée', 'min', 'Votre ticket', 'Numéros avant le vôtre', 'C’est votre tour !', 'Veuillez vous rendre au comptoir.', 'Gardez ce ticket ouvert pour voir quand vient votre tour.', 'Nous vous avertirons par {channels} quand ce sera votre tour.', 'Quitter la file', 'Quitter la file ? Votre place sera libérée.', 'Rester dans la file', 'Vous avez quitté la file.', 'Votre visite est terminée.', 'Appel en cours', 'Les suivants', 'Scannez pour vous enregistrer', 'L’enregistrement est en pause. Adressez-vous à l’accueil.', 'Cette page est actuellement indisponible.', 'Chargement…', 'Impossible de traiter la demande. Réessayez.', 'Recommencer', 'Retour', 'Touchez pour activer le son', 'Son indisponible. Consultez ce ticket pour connaître votre tour.'],
  it: ['Fai il check-in', 'Benvenuto', 'Entra in coda', 'Prenota un appuntamento', 'Ritiro ordini', 'Lista ospiti', 'Vedi menu', 'Sito web', 'Google Maps', 'Nome completo', 'Telefono', 'Prefisso internazionale', 'Email', 'Numero di persone', 'Servizio / Area', 'Facoltativo', 'Nessuna preferenza', 'Ora dell’appuntamento', 'Continua', 'Attesa stimata', 'min', 'Il tuo biglietto', 'Numeri prima del tuo', 'Tocca a te!', 'Vai al banco.', 'Tieni aperto questo pass per vedere quando tocca a te.', 'Ti avviseremo via {channels} quando sarà il tuo turno.', 'Esci dalla coda', 'Uscire dalla coda? Il tuo posto verrà liberato.', 'Resta in coda', 'Sei uscito dalla coda.', 'La tua visita è terminata.', 'Ora in chiamata', 'Prossimi in coda', 'Scansiona per il check-in', 'Il check-in è in pausa. Rivolgiti alla reception.', 'Questa pagina non è disponibile.', 'Caricamento…', 'Impossibile completare la richiesta. Riprova.', 'Ricomincia', 'Indietro', 'Tocca per attivare il suono', 'Audio non disponibile. Controlla questo pass per sapere quando tocca a te.'],
  ja: ['受付する', 'ようこそ', '順番待ちに参加', '予約する', '注文の受け取り', 'ゲストリスト', 'メニューを見る', 'ウェブサイト', 'Google マップ', '氏名', '電話番号', '国番号', 'メール', '人数', 'サービス・エリア', '任意', '指定なし', '予約日時', '続ける', '待ち時間の目安', '分', '受付番号', 'お待ちの組数', 'お客様の順番です！', 'カウンターへお越しください。', 'この画面を開いたまま順番をお待ちください。', '順番になりましたら {channels} でお知らせします。', '順番待ちを取り消す', '順番待ちを取り消しますか？受付番号は無効になります。', '順番待ちを続ける', '順番待ちを取り消しました。', 'ご利用が完了しました。', 'お呼び出し中', '次の受付番号', 'スキャンして受付', '受付を一時停止しています。フロントにお声がけください。', '現在このページをご利用いただけません。', '読み込み中…', '処理できませんでした。もう一度お試しください。', '最初に戻る', '戻る', 'タップして通知音を有効にする', '通知音を再生できません。この画面で順番をご確認ください。'],
  ko: ['체크인', '환영합니다', '대기열 참여', '예약하기', '픽업 주문', '게스트 명단', '메뉴 보기', '웹사이트', 'Google 지도', '이름', '전화번호', '국가 번호', '이메일', '방문 인원', '서비스 / 구역', '선택 사항', '선택 안 함', '예약 시간', '계속', '예상 대기 시간', '분', '내 번호표', '앞에 있는 팀', '고객님 차례입니다!', '카운터로 와 주세요.', '이 화면을 열어 두면 순서를 확인할 수 있습니다.', '차례가 되면 {channels}(으)로 알려 드립니다.', '대기 취소', '대기를 취소하시겠습니까? 현재 순번이 해제됩니다.', '계속 대기', '대기가 취소되었습니다.', '방문이 완료되었습니다.', '호출 중', '다음 순서', '스캔하여 체크인', '체크인이 일시 중지되었습니다. 안내 데스크에 문의하세요.', '현재 이 페이지를 사용할 수 없습니다.', '불러오는 중…', '요청을 완료하지 못했습니다. 다시 시도해 주세요.', '다시 시작', '뒤로', '탭하여 알림음 켜기', '알림음을 사용할 수 없습니다. 이 화면에서 순서를 확인하세요.'],
}

export type GuestMessages = Record<typeof keys[number], string>
export function guestMessages(language: Language) {
  return Object.fromEntries(keys.map((key, index) => [key, translations[language][index]])) as GuestMessages
}
