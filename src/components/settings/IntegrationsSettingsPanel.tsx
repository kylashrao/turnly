import { ArrowUpRight, Bot, CalendarDays, CodeXml, Copy, CreditCard, Network, PanelsTopLeft, Store, Workflow, Zap } from 'lucide-react'
import { useState } from 'react'
import { useWorkspaceQuery } from '../../hooks/useWorkspaceQuery'
import { joinPath } from '../../lib/guest'
import { workspaceAdmin } from '../../lib/workspaceAdmin'
import type { OperationalLocation } from '../../types/operations'
import { AdminDrawer, AdminForm, QueryStatus } from '../AdminControls'

const integrations = [
  { id:'calendar', name:'Calendar', tier:'Starter', Icon:CalendarDays, description:'Manage the calendar reference for reservation workflows.', field:'Calendar URL' },
  { id:'website', name:'Website embed', tier:'Starter', Icon:PanelsTopLeft, description:'Embed your public check-in page on your site.', field:'Website URL' },
  { id:'odoo', name:'Odoo POS', tier:'Growth', Icon:Store, description:'Store the Odoo instance and POS reference for your team.', field:'Odoo instance URL' },
  { id:'stripe', name:'Stripe', tier:'Growth', Icon:CreditCard, description:'Record your Stripe account reference for payment setup.', field:'Stripe dashboard URL' },
  { id:'zapier', name:'Zapier', tier:'Growth', Icon:Zap, description:'Configure the destination for a Zapier workflow.', field:'Zapier workflow URL' },
  { id:'make', name:'Make', tier:'Growth', Icon:Workflow, description:'Configure the destination for a Make scenario.', field:'Make scenario URL' },
  { id:'api', name:'API and Webhooks', tier:'Pro', Icon:CodeXml, description:'Store an HTTPS endpoint for an integration workflow.', field:'Webhook URL' },
  { id:'claude', name:'Claude', tier:'Pro', Icon:Bot, description:'Save a workspace or project reference for Claude.', field:'Project URL' },
  { id:'chatgpt', name:'ChatGPT', tier:'Pro', Icon:Network, description:'Save a workspace or project reference for ChatGPT.', field:'Project URL' },
] as const

type Integration = typeof integrations[number]
type Configuration = { enabled?: boolean; endpoint?: string; reference?: string }

export function IntegrationsSettingsPanel({ businessId, businessSlug, location }: {
  businessId: string; businessSlug: string; location: OperationalLocation
}) {
  const { data, error, refresh } = useWorkspaceQuery<Record<string,Configuration>>(businessId, 'integrations')
  const [selected, setSelected] = useState<Integration>()
  const [notice, setNotice] = useState('')
  return <section className="admin-panel">
    <header className="admin-panel-header"><div><h2>Integrations</h2><p>Manage the tools and connections used by your workspace.</p></div></header>
    {notice && <p className="ops-notice" role="status">{notice}</p>}
    <QueryStatus error={error} refresh={refresh} loading={!data} />
    {data && <div className="admin-integration-grid">
      {integrations.map(({ Icon, ...item }) => <article className="ops-section-panel admin-integration-card" key={item.id}>
        <div><span className="admin-card-icon"><Icon size={21} /></span><span className="admin-badge">{item.tier}</span></div>
        <h3>{item.name}</h3><p>{item.description}</p>
        <footer>{data[item.id]?.enabled && <span className="admin-badge" data-active="true">Configured</span>}
          <button type="button" className="ops-button" onClick={() => { setNotice(''); setSelected({ Icon, ...item }) }}>Configure <ArrowUpRight size={14} /></button>
        </footer>
      </article>)}
    </div>}
    {selected && data && <IntegrationDrawer key={selected.id} item={selected} settings={data[selected.id]} businessId={businessId}
      url={new URL(joinPath(businessSlug,location.slug), window.location.origin).href}
      close={() => setSelected(undefined)} saved={() => { setSelected(undefined); setNotice(selected.name + ' settings saved.'); refresh() }} />}
  </section>
}

function IntegrationDrawer({ item, settings, businessId, url, close, saved }: {
  item: Integration; settings?: Configuration; businessId: string; url: string; close: () => void; saved: () => void
}) {
  const [snippet, setSnippet] = useState<'iframe' | 'script'>('iframe')
  const [copyStatus, setCopyStatus] = useState('')
  const iframe = '<iframe src="' + url + '" title="Turnly check-in" width="100%" height="640" loading="lazy" style="border:0"></iframe>'
  const script = '<div id="turnly-check-in"></div>\n<script>\n  const frame = document.createElement("iframe");\n  frame.src = ' +
    JSON.stringify(url) + ';\n  frame.title = "Turnly check-in";\n  frame.width = "100%";\n  frame.height = "640";\n  frame.style.border = "0";\n  document.getElementById("turnly-check-in").appendChild(frame);\n</script>'
  const code = snippet === 'iframe' ? iframe : script

  return <AdminDrawer title={item.name} close={close}>
    <p className="admin-drawer-description">{item.description}</p>
    {item.id === 'website' && <section className="admin-snippets">
      <div className="admin-segmented" aria-label="Embed snippet format">{(['iframe','script'] as const).map(type =>
        <button type="button" key={type} aria-pressed={type === snippet} onClick={() => { setSnippet(type); setCopyStatus('') }}>{type}</button>)}</div>
      <label>Embed snippet<textarea readOnly value={code} rows={snippet === 'iframe' ? 4 : 9} onFocus={event => event.target.select()} /></label>
      <button type="button" className="ops-button" onClick={async () => {
        try { await navigator.clipboard.writeText(code); setCopyStatus('Snippet copied.') }
        catch { setCopyStatus('Select the snippet to copy it manually.') }
      }}><Copy size={15} />Copy snippet</button>
      {copyStatus && <p role="status">{copyStatus}</p>}
    </section>}
    <AdminForm close={close} submit={async fields => {
      await workspaceAdmin(businessId, 'save_integration', {
        id_key:item.id, endpoint:fields.get('endpoint'), reference:fields.get('reference'), active:fields.has('enabled'),
      })
      saved()
    }}>
      <label>{item.field}<input type="url" name="endpoint" placeholder="https://" defaultValue={settings?.endpoint ?? ''} maxLength={300} /></label>
      {item.id !== 'website' && <label>Account or project reference<input name="reference" defaultValue={settings?.reference ?? ''} maxLength={120} /></label>}
      <label className="ops-checkbox"><input type="checkbox" name="enabled" defaultChecked={settings?.enabled} /> Mark configuration ready</label>
      {item.id !== 'website' && <p>Save public URLs and references. Connect the provider separately to activate the workflow.</p>}
    </AdminForm>
  </AdminDrawer>
}
