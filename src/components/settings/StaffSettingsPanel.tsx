import { UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useWorkspaceQuery } from '../../hooks/useWorkspaceQuery'
import { workspaceAdmin, type StaffUser } from '../../lib/workspaceAdmin'
import { AdminForm, QueryStatus } from '../AdminControls'
import { Modal } from '../OperationsControls'

const roles: Record<string, string> = { owner: 'Owner', manager: 'Manager', staff: 'Staff', agent: 'Staff' }

export function StaffSettingsPanel({ businessId }: { businessId: string }) {
  const { data, error, refresh } = useWorkspaceQuery<StaffUser[]>(businessId, 'staff')
  const [invite, setInvite] = useState(false)
  const [sent, setSent] = useState(false)
  return <section className="ops-section-panel admin-panel">
    <header className="admin-panel-header">
      <div><h2>Staff users</h2><p>Manage the people who work in this business.</p></div>
      <button type="button" className="ops-button ops-primary" onClick={() => setInvite(true)}><UserPlus size={16} />Invite user</button>
    </header>
    {sent && <p className="ops-notice" role="status">Invitation recorded.</p>}
    <QueryStatus error={error} refresh={refresh} loading={!data} />
    {data && (data.length ? <div className="ops-table-scroll"><table>
      <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th></tr></thead>
      <tbody>{data.map(member => <tr key={member.id}>
        <td>{member.full_name}</td><td>{member.email}</td><td>{roles[member.role] ?? member.role}</td>
        <td><span className="admin-badge" data-active={member.status === 'Active'}>{member.status}</span></td>
      </tr>)}</tbody>
    </table></div> : <p className="admin-empty">No staff users yet.</p>)}
    {invite && <Modal title="Invite user" close={() => setInvite(false)}>
      <AdminForm close={() => setInvite(false)} label="Invite user" submit={async fields => {
        await workspaceAdmin(businessId, 'invite_staff', Object.fromEntries(fields))
        setInvite(false)
        setSent(true)
        refresh()
      }}>
        <label>Full name <small>Optional</small><input name="name" maxLength={120} autoComplete="name" /></label>
        <label>Email address<input type="email" name="email" maxLength={254} required /></label>
        <label>Role<select name="role" aria-label="Role"><option value="staff">Staff</option><option value="manager">Manager</option></select></label>
        <p>The team member is added as Invited.</p>
      </AdminForm>
    </Modal>}
  </section>
}
