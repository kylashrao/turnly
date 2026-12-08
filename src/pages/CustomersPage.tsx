import { ChevronLeft, ChevronRight, Search, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { AdminDrawer, AdminForm, QueryStatus } from '../components/AdminControls'
import { useWorkspaceQuery } from '../hooks/useWorkspaceQuery'
import { entryStatus, statusLabels } from '../lib/operations'
import { formatWorkspaceDate, workspaceAdmin, type CustomerSummary, type CustomerVisit } from '../lib/workspaceAdmin'

const pageSize = 25
const visitKinds: Record<string,string> = { queue:'Queue', reservation:'Reservation', pickup:'Pickup', guest:'Guest list' }

function Pagination({ page, hasMore, setPage }: { page: number; hasMore: boolean; setPage: (page: number) => void }) {
  return <div className="admin-pagination">
    <button type="button" className="ops-button" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft size={15} />Previous</button>
    <span>Page {page + 1}</span>
    <button type="button" className="ops-button" disabled={!hasMore} onClick={() => setPage(page + 1)}>Next<ChevronRight size={15} /></button>
  </div>
}

export function CustomersPage({ businessId, hour12 }: { businessId: string; hour12: boolean }) {
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('recent')
  const [page, setPage] = useState(0)
  const [customer, setCustomer] = useState<CustomerSummary>()
  const { data, error, refresh } = useWorkspaceQuery<CustomerSummary[]>(businessId,'customers',{search,sort,offset:page * pageSize},180)

  return <section className="ops-section-panel admin-panel">
    <header className="admin-panel-header"><div><h2>Returning visitors</h2><p>Customers with at least two visits across your locations.</p></div></header>
    <div className="admin-inline-actions admin-table-controls">
      <label className="board-search"><Search size={17} aria-hidden="true" /><span className="sr-only">Search customers</span>
        <input type="search" placeholder="Search name, email, or phone" value={search} onChange={event => { setSearch(event.target.value); setPage(0) }} /></label>
      <label className="admin-filter">Sort by<select aria-label="Sort customers" value={sort} onChange={event => { setSort(event.target.value); setPage(0) }}>
        <option value="recent">Most recent visit</option><option value="visits">Most visits</option><option value="name">Name A–Z</option>
      </select></label>
    </div>
    <QueryStatus error={error} refresh={refresh} loading={!data} />
    {data && (data.length ? <div className="ops-table-scroll"><table>
      <thead><tr><th>Name</th><th>Contact</th><th>Total visits</th><th>Last visit</th><th>Notes</th></tr></thead>
      <tbody>{data.slice(0,pageSize).map(item => <tr key={item.id}>
        <td><button type="button" className="admin-table-link" onClick={() => setCustomer(item)}>{item.full_name}</button></td>
        <td><span className="admin-contact-lines"><span>{item.email || '—'}</span>{item.phone && <span>{item.phone}</span>}</span></td>
        <td>{item.total_visits}</td><td>{formatWorkspaceDate(item.last_visit_at,undefined,hour12)}</td><td><span className="admin-note-preview">{item.notes || '—'}</span></td>
      </tr>)}</tbody>
    </table></div> : <div className="admin-empty"><UsersRound size={25} /><p>{search ? 'No returning customers match your search.' : 'Returning visitors will appear here after their second visit.'}</p></div>)}
    <Pagination page={page} hasMore={Boolean(data && data.length > pageSize)} setPage={setPage} />
    {customer && <CustomerDrawer key={customer.id} customer={customer} businessId={businessId} hour12={hour12} close={() => setCustomer(undefined)}
      saved={notes => { setCustomer({ ...customer,notes }); refresh() }} />}
  </section>
}

function CustomerDrawer({ customer, businessId, hour12, close, saved }: {
  customer: CustomerSummary; businessId: string; hour12: boolean; close: () => void; saved: (notes: string) => void
}) {
  const [page, setPage] = useState(0)
  const [updated, setUpdated] = useState(false)
  const { data, error, refresh } = useWorkspaceQuery<CustomerVisit[]>(businessId,'customer_visits',{id:customer.id,offset:page * pageSize})
  return <AdminDrawer title={customer.full_name} close={close}>
    <div className="admin-drawer-description admin-contact-lines">
      {customer.email && <a href={'mailto:' + customer.email}>{customer.email}</a>}
      {customer.phone && <a href={'tel:' + customer.phone}>{customer.phone}</a>}
      <span>{customer.total_visits} visits</span>
    </div>
    <AdminForm label="Save notes" submit={async fields => {
      const notes = String(fields.get('notes') ?? '').trim()
      await workspaceAdmin(businessId,'save_customer_notes',{id:customer.id,notes})
      saved(notes)
      setUpdated(true)
    }}>
      <label>Notes<textarea name="notes" rows={3} maxLength={4000} defaultValue={customer.notes ?? ''} /></label>
      {updated && <p role="status">Notes saved.</p>}
    </AdminForm>
    <h3 className="admin-subheading">Visit history</h3>
    <QueryStatus error={error} refresh={refresh} loading={!data} />
    {data && (data.length ? <ul className="admin-visit-list">{data.slice(0,pageSize).map(visit => <li key={visit.id}>
      <div><strong>{visit.list}</strong><span>{visit.location} · {formatWorkspaceDate(visit.visit_at,undefined,hour12)}</span></div>
      <div><span className="admin-badge">{visitKinds[visit.kind] ?? visit.kind}</span><span>{statusLabels[entryStatus(visit.status)]}</span></div>
    </li>)}</ul> : <p className="admin-empty">No past visits recorded.</p>)}
    <Pagination page={page} hasMore={Boolean(data && data.length > pageSize)} setPage={setPage} />
  </AdminDrawer>
}
