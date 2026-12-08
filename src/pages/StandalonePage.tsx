import { ArrowLeft, ListOrdered } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Messages } from '../lib/localization'

export function StandalonePage({ messages, checkIn = false }: { messages: Messages; checkIn?: boolean }) {
  return (
    <main className="standalone">
      <section className="panel">
        <span className="logo"><ListOrdered size={20} aria-hidden="true" /></span>
        <h1>{checkIn ? messages.welcome : messages.notFound}</h1>
        {checkIn && <p>{messages.demoCheckIn}</p>}
        <Link className="text-link" to="/"><ArrowLeft size={16} aria-hidden="true" />{messages.back}</Link>
      </section>
    </main>
  )
}
