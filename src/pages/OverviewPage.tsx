import { ArrowUpRight, CheckCircle2, Clock3, UserRound } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Link, useHref } from 'react-router-dom'
import type { Messages } from '../lib/localization'
import type { Entry } from '../types/turnly'

type QueueStatus = Extract<Entry['status'], 'waiting' | 'serving' | 'completed'>

const sampleQueue: { ticket: string; customer: string; status: QueueStatus }[] = [
  { ticket: 'A-101', customer: 'Avery Chen', status: 'completed' },
  { ticket: 'A-102', customer: 'Maya Patel', status: 'serving' },
  { ticket: 'A-103', customer: 'Jordan Lee', status: 'waiting' },
  { ticket: 'A-104', customer: 'Sam Rivera', status: 'waiting' },
]

const metrics = [
  { status: 'waiting', Icon: Clock3 },
  { status: 'serving', Icon: UserRound },
  { status: 'completed', Icon: CheckCircle2 },
] as const

export function OverviewPage({ messages }: { messages: Messages }) {
  const checkInPath = useHref('/check-in')
  const checkInUrl = new URL(checkInPath, window.location.origin).href

  return (
    <>
      <div className="page-heading">
        <span className="workspace-label">{messages.preview}</span>
        <h1>{messages.heading}</h1>
        <p>{messages.intro}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {metrics.map(({ status, Icon }) => (
          <div className="panel metric" key={status}>
            <div className="metric-label"><Icon size={17} aria-hidden="true" />{messages[status]}</div>
            <strong>{sampleQueue.filter(entry => entry.status === status).length}</strong>
          </div>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="panel queue">
          <h2>{messages.queue}</h2>
          <div className="overflow-x-auto">
            <table aria-label={messages.queue}>
              <thead>
                <tr>
                  <th scope="col">{messages.ticket}</th>
                  <th scope="col">{messages.customer}</th>
                  <th scope="col">{messages.status}</th>
                </tr>
              </thead>
              <tbody>
                {sampleQueue.map(entry => (
                  <tr key={entry.ticket}>
                    <td>{entry.ticket}</td>
                    <td>{entry.customer}</td>
                    <td><span className="status" data-status={entry.status}>{messages[entry.status]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="panel check-in">
          <h2>{messages.checkIn}</h2>
          <p>{messages.scan}</p>
          <QRCodeSVG value={checkInUrl} size={144} marginSize={4} aria-hidden="true" />
          <Link className="text-link" to="/check-in">
            {messages.openPage}<ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </section>
      </div>
    </>
  )
}
