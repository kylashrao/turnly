import { ArrowUpRight, ImagePlus, ListOrdered, QrCode } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useState, type CSSProperties } from 'react'
import { useWorkspaceQuery } from '../../hooks/useWorkspaceQuery'
import { brandStyle, joinPath, safeUrl } from '../../lib/guest'
import { categories, countriesFor, logoTypes } from '../../lib/onboarding'
import { workspaceAdmin, type BusinessSettings } from '../../lib/workspaceAdmin'
import type { OperationalLocation } from '../../types/operations'
import { AdminForm, QueryStatus } from '../AdminControls'
import { Modal } from '../OperationsControls'

const countryOptions = countriesFor('en')
const currencyCodes = ['INR','USD','EUR','GBP','BRL','MXN','CAD','AUD','CHF','JPY','KRW','SGD','AED','NZD','ZAR']
const validColor = /^#[\da-f]{6}$/i

function logoData(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Invalid image.'))
    reader.onerror = () => reject(new Error('We couldn’t read that image.'))
    reader.readAsDataURL(file)
  })
}

export function BusinessSettingsPanel({ businessId, location, refreshWorkspace }: {
  businessId: string; location: OperationalLocation; refreshWorkspace: () => void
}) {
  const query = useWorkspaceQuery<BusinessSettings>(businessId, 'business')
  return <>
    <QueryStatus error={query.error} refresh={query.refresh} loading={!query.data} />
    {query.data && <BusinessForm business={query.data} businessId={businessId} location={location}
      onSave={() => { query.refresh(); refreshWorkspace() }} />}
  </>
}

function BusinessForm({ business, businessId, location, onSave }: {
  business: BusinessSettings; businessId: string; location: OperationalLocation; onSave: () => void
}) {
  const [name, setName] = useState(business.name)
  const [slug, setSlug] = useState(business.slug)
  const [color, setColor] = useState(business.brand_color || '#D97706')
  const [logo, setLogo] = useState(business.logo_url)
  const [uploadError, setUploadError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [done, setDone] = useState(false)
  const [qr, setQr] = useState(false)
  const url = new URL(joinPath(business.slug, location.slug), window.location.origin).href
  const previewLogo = safeUrl(logo, true)
  const categoryOptions = [...new Set([...categories.map(item => item.name), ...(business.category ? [business.category] : [])])]
  const currencyOptions = [...new Set([...currencyCodes, business.currency])].filter(Boolean)

  async function chooseLogo(file: File | undefined) {
    if (!file) return
    setUploadError('')
    if (!logoTypes.includes(file.type) || !file.size || file.size > 2 * 1024 * 1024) {
      setUploadError('Choose a PNG, JPG, GIF, or WebP image up to 2 MB.')
      return
    }
    setUploading(true)
    try { setLogo(await logoData(file)) }
    catch { setUploadError('We couldn’t read that image.') }
    finally { setUploading(false) }
  }

  return <div className="business-settings-grid">
    <section className="ops-section-panel admin-panel">
      <header className="admin-panel-header"><div><h2>Business profile</h2><p>Manage your public identity and regional settings.</p></div></header>
      {done && <p className="ops-notice" role="status">Business settings saved.</p>}
      <AdminForm submit={async fields => {
        if (uploading) throw new Error('Wait for the logo preview to finish loading.')
        setDone(false)
        await workspaceAdmin(businessId, 'save_business', { ...Object.fromEntries(fields), name, slug, brand_color: color, logo_url: logo })
        setDone(true)
        onSave()
      }}>
        <label>Brand name<input value={name} onChange={event => setName(event.target.value)} maxLength={30} required /></label>
        <label>Custom link slug<input value={slug} onChange={event => setSlug(event.target.value.toLowerCase().replace(/\s+/g, '-'))}
          minLength={2} maxLength={64} pattern="[a-z0-9]+(-[a-z0-9]+)*" spellCheck={false} required /></label>
        <div className="ops-form-grid">
          <label>Country<select name="country" aria-label="Country" defaultValue={business.country ?? 'IN'} required>
            {countryOptions.map(country => <option key={country.code} value={country.code}>{country.name}</option>)}
          </select></label>
          <label>Business category<select name="category" aria-label="Business category" defaultValue={business.category ?? ''} required>
            <option value="" disabled>Select a category</option>{categoryOptions.map(category => <option key={category}>{category}</option>)}
          </select></label>
          <label>Currency<select name="currency" aria-label="Currency" defaultValue={business.currency}>{currencyOptions.map(code => <option key={code}>{code}</option>)}</select></label>
          <label>Time format<select name="time_format" aria-label="Time format" defaultValue={business.time_format === '24h' || business.time_format === '24' ? '24h' : '12h'}>
            <option value="12h">12-hour · 2:30 PM</option><option value="24h">24-hour · 14:30</option>
          </select></label>
        </div>
        <div className="ops-form-grid">
          <div className="admin-logo-field">
            <label><span><ImagePlus size={16} /> Brand logo</span><input type="file" accept={logoTypes.join(',')} disabled={uploading}
              onChange={event => { void chooseLogo(event.target.files?.[0]); event.target.value = '' }} /></label>
            {logo && <button type="button" className="ops-button" onClick={() => { setLogo(null); setUploadError('') }}>Remove logo</button>}
          </div>
          <div className="admin-color-field">
            <label>Button hex color<input value={color} onChange={event => setColor(event.target.value)} maxLength={7} pattern="#[0-9A-Fa-f]{6}" required /></label>
            <input type="color" aria-label="Choose button color" value={validColor.test(color) ? color : '#d97706'} onChange={event => setColor(event.target.value.toUpperCase())} />
          </div>
        </div>
        {uploadError && <p className="ops-error" role="alert">{uploadError}</p>}
      </AdminForm>
    </section>
    <aside className="ops-section-panel admin-panel brand-settings-preview">
      <header className="admin-panel-header"><div><h2>Public check-in preview</h2><p>{location.name}</p></div></header>
      <div className="brand-preview-card" style={brandStyle(color) as CSSProperties | undefined}>
        <span className="brand-preview-logo">{previewLogo ? <img src={previewLogo} alt="" /> : <ListOrdered size={23} />}</span>
        <h3>{name.trim() || 'Turnly'}</h3>
        <code>{'/join/' + (slug || 'your-business') + '/' + location.slug}</code>
        <span className="brand-preview-button">Join a queue</span>
      </div>
      <div className="admin-inline-actions">
        <a className="ops-button" href={url} target="_blank" rel="noreferrer">Public check-in <ArrowUpRight size={16} /></a>
        <button type="button" className="ops-button" onClick={() => setQr(true)}><QrCode size={16} /> View QR code</button>
      </div>
      {qr && <Modal title="Public check-in QR code" close={() => setQr(false)}>
        <div className="ops-qr"><QRCodeSVG value={url} size={224} marginSize={4} aria-label="Public check-in QR code" /><a href={url} target="_blank" rel="noreferrer">{url}</a></div>
      </Modal>}
    </aside>
  </div>
}
