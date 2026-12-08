import { Check, CreditCard, Plus } from 'lucide-react'
import { useState } from 'react'
import { useWorkspaceQuery } from '../../hooks/useWorkspaceQuery'
import { formatWorkspaceDate, plans, workspaceAdmin, type BillingData } from '../../lib/workspaceAdmin'
import { AdminForm, QueryStatus } from '../AdminControls'
import { Modal } from '../OperationsControls'

export function BillingSettingsPanel({ businessId }: { businessId: string }) {
  const { data, error, refresh } = useWorkspaceQuery<BillingData>(businessId, 'billing')
  const [dialog, setDialog] = useState<'plans' | 'credits'>()
  const [notice, setNotice] = useState('')
  const [plan, setPlan] = useState<string>()
  const trialEnd = data?.trial_ends_at
  const payments = data?.payments.filter(payment => payment.kind === 'payment') ?? []
  const requests = data?.payments.filter(payment => payment.kind !== 'payment') ?? []
  function saved(message: string) { setDialog(undefined); setNotice(message); refresh() }

  return <div className="admin-stack">
    <section className="ops-section-panel admin-panel">
      <header className="admin-panel-header">
        <div><h2>{data?.plan || (trialEnd && Date.parse(trialEnd) > Date.now() ? 'Free trial' : 'Plan and usage')}</h2>
          <p>{trialEnd ? (Date.parse(trialEnd) > Date.now() ? 'Trial ends ' : 'Trial ended ') + formatWorkspaceDate(trialEnd) : 'Track allowances and usage for this business.'}</p></div>
        <div className="admin-inline-actions">
          <button type="button" className="ops-button" onClick={() => setDialog('credits')}><Plus size={16} />Buy additional credits</button>
          <button type="button" className="ops-button ops-primary" onClick={() => { setPlan(undefined); setDialog('plans') }}><CreditCard size={16} />Choose a plan</button>
        </div>
      </header>
      {notice && <p className="ops-notice" role="status">{notice}</p>}
      <QueryStatus error={error} refresh={refresh} loading={!data} />
      {data && <div className="admin-allowances">
        {data.allowances.map(item => <div key={item.label}>
          <div><h3>{item.label}</h3><span>{item.usage.toLocaleString()}{item.remaining ? ' remaining' : ''}
            {item.unlimited ? ' · Unlimited' : item.limit !== null && ' / ' + item.limit.toLocaleString()}</span></div>
          {item.limit !== null
            ? <progress aria-label={item.label} max={Math.max(item.limit,1)} value={Math.min(item.usage,item.limit)} />
            : <span className="allowance-track" data-unlimited={item.unlimited} aria-label={item.unlimited ? 'Unlimited' : 'Allowance unavailable'} />}
        </div>)}
      </div>}
    </section>
    <section className="ops-section-panel admin-panel">
      <header className="admin-panel-header"><h2>Payment History</h2></header>
      <div className="ops-table-scroll"><table>
        <thead><tr><th>Date</th><th>Description</th><th>Amount</th><th>Status</th></tr></thead>
        <tbody>{payments.length ? payments.map(payment => <tr key={payment.id}>
          <td>{formatWorkspaceDate(payment.created_at)}</td><td>{payment.description}</td>
          <td>{payment.amount === null ? '—' : new Intl.NumberFormat(undefined,{style:'currency',currency:payment.currency}).format(payment.amount)}</td>
          <td><span className="admin-badge">{payment.status}</span></td>
        </tr>) : <tr><td colSpan={4}>{data ? 'No payments recorded.' : '—'}</td></tr>}</tbody>
      </table></div>
      {requests.length > 0 && <><h3 className="admin-subheading">Billing requests</h3>
        <ul className="admin-request-list">{requests.map(request => <li key={request.id}><span>{request.description}</span><span className="admin-badge">{request.status}</span></li>)}</ul></>}
    </section>
    {dialog && <Modal title={dialog === 'plans' ? 'Choose a plan' : 'Buy additional credits'} close={() => setDialog(undefined)}>
      {dialog === 'plans' ? <AdminForm close={() => setDialog(undefined)} label="Request plan" submit={async () => {
        if (!plan) throw new Error('Choose a plan.')
        await workspaceAdmin(businessId, 'request_billing', { kind:'plan_request', plan })
        saved(plan + ' plan request recorded.')
      }}>
        <div className="admin-plan-options">
          {plans.map(item => <label key={item.name} data-selected={plan === item.name}>
            <span><input type="radio" name="plan" value={item.name} checked={plan === item.name} required onChange={() => setPlan(item.name)} /><strong>{item.name}</strong></span>
            <small>{item.subtitle}</small>
            {['Unlimited visits and queues', 'Flat pricing per additional location', ...item.features].map(feature => <small key={feature}><Check size={14} />{feature}</small>)}
          </label>)}
        </div>
        <p>Your request appears in Billing requests while it is pending.</p>
      </AdminForm> : <AdminForm close={() => setDialog(undefined)} label="Request credits" submit={async fields => {
        await workspaceAdmin(businessId, 'request_billing', { kind:'credit_request', credits:Number(fields.get('credits')) })
        saved('Messaging credit request recorded.')
      }}>
        <label>Messaging credits<input name="credits" type="number" min={100} max={100000} step={1} defaultValue={100} required /></label>
        <p>Submit a purchase request for the number of credits your team needs.</p>
      </AdminForm>}
    </Modal>}
  </div>
}
