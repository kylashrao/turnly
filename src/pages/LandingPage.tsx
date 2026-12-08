import { ArrowRight, CalendarDays, Check, ChevronDown, Globe, ListOrdered, MapPin, UsersRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { QueuePreview } from '../components/QueuePreview'
import type { Preferences } from '../hooks/usePreferences'
import { languages, type Language } from '../lib/localization'

const labels = {
  en: ['Product', 'Solutions', 'Pricing', 'Log in', 'Try for free', 'Guest flow management', 'Less waiting.', 'Better welcomes.', 'Run waitlists, reservations, pickups, and guest lists from one dashboard. Give your team a clear view of who’s next.'],
  es: ['Producto', 'Soluciones', 'Precios', 'Iniciar sesión', 'Prueba gratis', 'Gestión de llegadas', 'Menos espera.', 'Una mejor bienvenida.', 'Gestiona listas de espera, reservas, recogidas y listas de invitados desde un solo panel. Tu equipo sabrá a quién atender a continuación.'],
  pt: ['Produto', 'Soluções', 'Preços', 'Entrar', 'Experimente grátis', 'Gestão de chegadas', 'Menos espera.', 'Uma recepção melhor.', 'Gerencie filas de espera, reservas, retiradas e listas de convidados em um só painel. Sua equipe sabe quem é o próximo.'],
  de: ['Produkt', 'Lösungen', 'Preise', 'Anmelden', 'Kostenlos testen', 'Besuchermanagement', 'Weniger Wartezeit.', 'Ein besserer Empfang.', 'Verwalten Sie Wartelisten, Reservierungen, Abholungen und Gästelisten zentral. Ihr Team sieht, wer als Nächstes dran ist.'],
  fr: ['Produit', 'Solutions', 'Tarifs', 'Se connecter', 'Essayer gratuitement', 'Gestion des arrivées', 'Moins d’attente.', 'Un meilleur accueil.', 'Gérez les files d’attente, les réservations, les retraits et les listes d’invités depuis un seul tableau de bord. Votre équipe sait qui accueillir ensuite.'],
  it: ['Prodotto', 'Soluzioni', 'Prezzi', 'Accedi', 'Prova gratis', 'Gestione degli arrivi', 'Meno attesa.', 'Un’accoglienza migliore.', 'Gestisci code, prenotazioni, ritiri e liste degli ospiti da un unico pannello. Il tuo team saprà chi accogliere per primo.'],
  ja: ['製品', 'ソリューション', '料金', 'ログイン', '無料で試す', '来店受付の管理', '待ち時間を短く。', 'もっとスムーズに。', '順番待ち、予約、受け取り、ゲストリストを一つの画面で管理。次に案内するお客様がすぐにわかります。'],
  ko: ['제품', '솔루션', '요금', '로그인', '무료 체험', '방문 고객 관리', '기다림은 줄이고.', '맞이는 더 편하게.', '대기열, 예약, 픽업, 게스트 명단을 한 화면에서 관리하세요. 직원이 다음에 안내할 고객을 바로 확인할 수 있습니다.'],
} as const

const solutions = [
  ['Restaurants', 'Manage walk-ins alongside table reservations.'],
  ['Barbershops', 'Give walk-ins a place in line as soon as they arrive.'],
  ['Salons', 'Keep appointments and walk-in queues organized.'],
  ['Clinics', 'Give front-desk staff a shared view of who’s waiting.'],
  ['Hotels', 'Organize arrivals during busy check-in periods.'],
  ['Retail', 'Manage store queues and order pickups in one place.'],
  ['Events', 'Check names off the guest list as people arrive.'],
] as const

const plans = [
  { title: 'Starter', description: 'For a single front desk getting organized.', feature: 'Walk-in waitlists' },
  { title: 'Growth', description: 'For teams managing more ways to welcome guests.', feature: 'Waitlists and reservations' },
  { title: 'Pro', description: 'For teams coordinating service across locations.', feature: 'All guest workflows' },
]

export function LandingPage({ preferences }: { preferences: Preferences }) {
  const [product, solutionLabel, pricing, login, trial, category, headline, emphasis, intro] = labels[preferences.language]

  return (
    <div className="marketing">
      <header className="marketing-header">
        <div className="marketing-nav">
          <Link className="wordmark public-wordmark" to="/"><span className="logo"><ListOrdered size={20} aria-hidden="true" /></span>Turnly</Link>
          <nav aria-label={preferences.messages.workspace}>
            <a href="#product">{product}</a>
            <details className="solutions-menu">
              <summary>{solutionLabel}<ChevronDown size={14} /></summary>
              <div>
                {solutions.map(([name], index) => (
                  <a key={name} href={'#solution-' + index} onClick={event => event.currentTarget.closest('details')?.removeAttribute('open')}>{name}</a>
                ))}
              </div>
            </details>
            <a href="#pricing">{pricing}</a>
          </nav>
          <div className="marketing-actions">
            <label className="language-control">
              <Globe size={16} aria-hidden="true" />
              <span className="sr-only">{preferences.messages.language}</span>
              <select value={preferences.language} onChange={event => preferences.update({ language: event.target.value as Language })}>
                {Object.entries(languages).map(([code, name]) => <option key={code} lang={code} value={code}>{name}</option>)}
              </select>
            </label>
            <Link to="/login">{login}</Link>
            <Link className="button button-primary" to="/signup">{trial}</Link>
          </div>
        </div>
      </header>
      <main className="marketing-content">
        <section id="product" className="marketing-hero">
          <div>
            <span className="hero-kicker"><span />{category}</span>
            <h1>{headline}<br /><em>{emphasis}</em></h1>
            <p>{intro}</p>
            <div className="hero-actions">
              <Link className="button button-primary" to="/signup">{trial}<ArrowRight size={18} /></Link>
              <a className="button button-secondary" href="#pricing">{pricing}</a>
            </div>
          </div>
          <QueuePreview />
        </section>
        <section className="marketing-benefits" aria-label={product}>
          <div><UsersRound size={21} /><span><strong>Manage walk-ins</strong><small>Keep service moving with a live waitlist.</small></span></div>
          <div><CalendarDays size={21} /><span><strong>Welcome reservations</strong><small>See scheduled guests alongside arrivals.</small></span></div>
          <div><MapPin size={21} /><span><strong>Bring locations together</strong><small>Give each location its own workspace.</small></span></div>
        </section>
        <section className="marketing-section">
          <h2>{solutionLabel}</h2>
          <div className="solution-grid">
            {solutions.map(([name, description], index) => <article key={name} id={'solution-' + index}><h3>{name}</h3><p>{description}</p></article>)}
          </div>
        </section>
        <section id="pricing" className="marketing-section">
          <h2>{pricing}</h2>
          <p>Every tier includes unlimited visits and queues. Add locations at a flat rate per location.</p>
          <div className="pricing-grid">
            {plans.map(plan => (
              <article className="pricing-card" key={plan.title}>
                <h3>{plan.title}</h3>
                <p>{plan.description}</p>
                <ul>{['Unlimited visits', 'Unlimited queues', 'Flat-rate location add-ons', plan.feature].map(feature => <li key={feature}><Check size={16} />{feature}</li>)}</ul>
                <Link className="button button-secondary" to="/signup">{trial}<ArrowRight size={16} /></Link>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}
