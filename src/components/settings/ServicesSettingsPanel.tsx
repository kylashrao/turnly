import { Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { useWorkspaceQuery } from '../../hooks/useWorkspaceQuery'
import { workspaceAdmin, type ServiceCategory, type WorkspaceService } from '../../lib/workspaceAdmin'
import type { OperationalLocation } from '../../types/operations'
import { AdminForm, QueryStatus } from '../AdminControls'
import { Modal } from '../OperationsControls'

type Editor = { type:'service'; record?:WorkspaceService } | { type:'category'; record?:ServiceCategory }

export function ServicesSettingsPanel({ businessId, locations }: { businessId: string; locations: OperationalLocation[] }) {
  const { data, error, refresh } = useWorkspaceQuery<{ services:WorkspaceService[]; categories:ServiceCategory[] }>(businessId,'services')
  const [editor, setEditor] = useState<Editor>()
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [filter, setFilter] = useState('')
  const locationNames = new Map(locations.map(location => [location.id,location.name]))
  const categoryNames = new Map(data?.categories.map(category => [category.id,category.name]) ?? [])

  async function toggle(type: Editor['type'], item: ServiceCategory | WorkspaceService) {
    setBusy(item.id)
    setMessage('')
    try {
      await workspaceAdmin(businessId,'save_' + type,{ ...item, active:!item.is_active })
      refresh()
    } catch (failure) {
      setMessage(failure instanceof Error ? failure.message : 'We couldn’t update that setting.')
    } finally { setBusy('') }
  }

  return <div className="admin-stack">
    {message && <p className="ops-error" role="alert">{message}</p>}
    <QueryStatus error={error} refresh={refresh} loading={!data} />
    {data && <>
      <section className="ops-section-panel admin-panel">
        <header className="admin-panel-header"><div><h2>Services</h2><p>Manage the services and durations guests can choose.</p></div>
          <button type="button" className="ops-button ops-primary" onClick={() => setEditor({type:'service'})}><Plus size={16} />Create service</button></header>
        <label className="admin-filter">Location<select value={filter} aria-label="Filter services by location" onChange={event => setFilter(event.target.value)}>
          <option value="">All locations</option>{locations.map(location => <option key={location.id} value={location.id}>{location.name}</option>)}
        </select></label>
        <div className="ops-table-scroll"><table><thead><tr><th>Service</th><th>Location</th><th>Category</th><th>Duration</th><th>Active</th><th>Actions</th></tr></thead>
          <tbody>{data.services.filter(item => !filter || item.location_id === filter).map(item => <tr key={item.id}>
            <td>{item.name}</td><td>{locationNames.get(item.location_id) ?? '—'}</td><td>{item.category_id ? categoryNames.get(item.category_id) ?? '—' : '—'}</td>
            <td>{item.duration_minutes} min</td>
            <td><input type="checkbox" role="switch" aria-label={'Active service: ' + item.name} checked={item.is_active} disabled={!!busy} onChange={() => void toggle('service',item)} /></td>
            <td><button type="button" className="ops-button" onClick={() => setEditor({type:'service',record:item})}><Pencil size={14} />Edit<span className="sr-only"> {item.name}</span></button></td>
          </tr>)}</tbody>
        </table></div>
        {!data.services.some(item => !filter || item.location_id === filter) && <p className="admin-empty">No services at these locations.</p>}
      </section>
      <section className="ops-section-panel admin-panel">
        <header className="admin-panel-header"><div><h2>Categories</h2><p>Disabling a category pauses the services assigned to it.</p></div>
          <button type="button" className="ops-button" onClick={() => setEditor({type:'category'})}><Plus size={16} />Create category</button></header>
        {data.categories.length ? <div className="ops-table-scroll"><table><thead><tr><th>Category</th><th>Active</th><th>Actions</th></tr></thead>
          <tbody>{data.categories.map(item => <tr key={item.id}><td>{item.name}</td>
            <td><input type="checkbox" role="switch" aria-label={'Active category: ' + item.name} checked={item.is_active} disabled={!!busy} onChange={() => void toggle('category',item)} /></td>
            <td><button type="button" className="ops-button" onClick={() => setEditor({type:'category',record:item})}><Pencil size={14} />Edit<span className="sr-only"> {item.name}</span></button></td></tr>)}
        </tbody></table></div> : <p className="admin-empty">No categories yet.</p>}
      </section>
      {editor && <Modal title={(editor.record ? 'Edit ' : 'Create ') + editor.type} close={() => setEditor(undefined)}>
        <AdminForm close={() => setEditor(undefined)} submit={async fields => {
          await workspaceAdmin(businessId,'save_' + editor.type,{ ...Object.fromEntries(fields),id:editor.record?.id,active:fields.has('active') })
          setEditor(undefined)
          refresh()
        }}>
          <label>{editor.type === 'service' ? 'Service name' : 'Category name'}<input name="name" defaultValue={editor.record?.name} maxLength={editor.type === 'service' ? 120 : 80} required /></label>
          {editor.type === 'service' && <div className="ops-form-grid">
            <label>Location<select name="location_id" aria-label="Service location" defaultValue={editor.record?.location_id ?? (filter || locations[0]?.id)} required>
              {locations.map(location => <option key={location.id} value={location.id}>{location.name}</option>)}
            </select></label>
            <label>Duration (minutes)<input type="number" name="duration_minutes" min={1} max={1440} defaultValue={editor.record?.duration_minutes ?? 15} required /></label>
            <label>Category<select name="category_id" aria-label="Service category" defaultValue={editor.record?.category_id ?? ''}><option value="">Uncategorized</option>
              {data.categories.map(item => <option key={item.id} value={item.id}>{item.name}{item.is_active ? '' : ' (Inactive)'}</option>)}
            </select></label>
          </div>}
          <label className="ops-checkbox"><input name="active" type="checkbox" defaultChecked={editor.record?.is_active ?? true} />Active</label>
        </AdminForm>
      </Modal>}
    </>}
  </div>
}
