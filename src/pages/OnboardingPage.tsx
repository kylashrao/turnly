import { ArrowLeft, ArrowRight, Check, ChevronDown, CircleAlert, ImagePlus, ListOrdered, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { categories, countriesFor, extraLocationOptions, guestOptions, logoTypes, referralOptions, timezones, type GuestOption } from '../lib/onboarding'

const steps = [
  { label: 'Business', title: 'Tell us about your business', description: 'Add the details for your first location.' },
  { label: 'Guest options', title: 'How do you want to welcome guests?', description: 'Choose every option your team needs.' },
  { label: 'About you', title: 'A bit more about you', description: 'Finish setting up your owner account.' },
]

function Pills({ name, label, options, value, update }: {
  name: string
  label: string
  options: string[]
  value: string
  update: (value: string) => void
}) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="onboarding-pills">
        {options.map(option => (
          <label key={option} className={option === value ? 'selected' : ''}>
            <input className="sr-only" type="radio" name={name} checked={option === value} onChange={() => update(option)} required />
            {option}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function readLogo(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Invalid image'))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

export function OnboardingPage({ language, onComplete }: { language: string; onComplete: () => void }) {
  const [step, setStep] = useState(0)
  const [business, setBusiness] = useState({ category: '', name: '', country: 'IN', address: '', city: '', timezone: 'Asia/Kolkata' })
  const [logo, setLogo] = useState<File>()
  const [logoPreview, setLogoPreview] = useState('')
  const [guestTypes, setGuestTypes] = useState<GuestOption[]>([])
  const [owner, setOwner] = useState({ name: '', locations: 'None', referral: '', accepted: false })
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const navigate = useNavigate()
  const categoryId = useId()
  const countryId = useId()
  const timezoneId = useId()
  const countries = useMemo(() => countriesFor(language), [language])
  const selectedCategory = categories.find(item => item.name === business.category)
  const termsUrl = import.meta.env.VITE_TERMS_URL
  const privacyUrl = import.meta.env.VITE_PRIVACY_URL

  useEffect(() => {
    heading.current?.focus()
  }, [step])

  useEffect(() => {
    if (!logo) {
      setLogoPreview('')
      return
    }
    const url = URL.createObjectURL(logo)
    setLogoPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [logo])

  function updateBusiness(field: keyof typeof business, value: string) {
    setBusiness(current => ({ ...current, [field]: value }))
    setError('')
  }

  function changeStep(next: number) {
    setError('')
    setStep(next)
  }

  function chooseLogo(file: File | undefined) {
    if (!file) return
    if (!logoTypes.includes(file.type) || file.size > 2 * 1024 * 1024) {
      setError('Choose a PNG, JPG, WEBP, or GIF image up to 2 MB.')
      return
    }
    setLogo(file)
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (step === 0 && (!business.category || !business.name.trim() || !business.address.trim() || !business.city.trim())) {
      setError('Select a category and enter your business name, address, and city.')
      return
    }
    if (step === 1 && !guestTypes.length) {
      setError('Choose at least one way to welcome guests.')
      return
    }
    if (step < steps.length - 1) {
      changeStep(step + 1)
      return
    }
    if (!supabase || pending) return
    if (!owner.name.trim() || !owner.referral || !owner.accepted) {
      setError('Enter your name, choose a referral source, and accept the Terms and Privacy Policy.')
      return
    }
    setPending(true)
    setError('')
    try {
      const { data: locationId, error: setupError } = await supabase.rpc('complete_turnly_onboarding', {
        details: {
          ...business,
          name: business.name.trim(),
          address: business.address.trim(),
          city: business.city.trim(),
          logo: logo ? await readLogo(logo) : null,
          guest_types: guestTypes,
          owner_name: owner.name.trim(),
          extra_locations: owner.locations,
          referral_source: owner.referral,
          terms_accepted: owner.accepted,
        },
      })
      if (setupError || typeof locationId !== 'string') throw setupError ?? new Error('Missing location')
      onComplete()
      void navigate('/locations/' + locationId, { replace: true })
    } catch {
      setError('We couldn’t finish setting up your account. Your details are still here. Please try again.')
      setPending(false)
    }
  }

  return (
    <main className="onboarding-layout">
      <aside className="onboarding-side">
        <div className="wordmark public-wordmark"><span className="logo"><ListOrdered size={20} aria-hidden="true" /></span>Turnly</div>
        <ol className="wizard-progress" aria-label="Account setup progress">
          {steps.map((item, index) => (
            <li key={item.label} aria-current={step === index ? 'step' : undefined} data-complete={step > index}>
              <span>{step > index ? <Check size={16} aria-label="Completed" /> : index + 1}</span>{item.label}
            </li>
          ))}
        </ol>
        <button type="button" className="back-link" disabled={pending} onClick={() => void supabase?.auth.signOut({ scope: 'local' })}>Log out</button>
      </aside>
      <div className="onboarding-content">
        <div className="wizard-card">
          <div className="page-heading">
            <h1 ref={heading} tabIndex={-1}>{steps[step].title}</h1>
            <p>{steps[step].description}</p>
          </div>
          {error && <div className="notice form-notice" role="alert"><CircleAlert size={18} aria-hidden="true" />{error}</div>}
          <form onSubmit={submit} className="form-stack">
            <fieldset className="wizard-fields" disabled={pending} aria-label={steps[step].label}>
              {step === 0 && (
                <>
                  <div className="field">
                    <span id={categoryId}>Business category</span>
                    <details className="category-picker">
                      <summary aria-labelledby={categoryId + ' ' + categoryId + '-value'}>
                        {selectedCategory && <selectedCategory.Icon size={18} aria-hidden="true" />}
                        <span id={categoryId + '-value'}>{business.category || 'Choose a category'}</span><ChevronDown size={16} />
                      </summary>
                      <div className="category-options">
                        {categories.map(({ name, Icon }) => (
                          <button type="button" key={name} aria-pressed={name === business.category} onClick={event => {
                            const menu = event.currentTarget.closest('details')
                            updateBusiness('category', name)
                            menu?.removeAttribute('open')
                            menu?.querySelector('summary')?.focus()
                          }}><Icon size={17} aria-hidden="true" />{name}{name === business.category && <Check size={16} />}</button>
                        ))}
                      </div>
                    </details>
                  </div>
                  <label><span className="field-caption">Business name <small>{business.name.length}/30</small></span>
                    <input value={business.name} onChange={event => updateBusiness('name', event.target.value)} autoComplete="organization" maxLength={30} required />
                  </label>
                  <div className="field-grid">
                    <label><span id={countryId}>Country</span><select aria-labelledby={countryId} value={business.country} onChange={event => updateBusiness('country', event.target.value)} autoComplete="country">
                      {countries.map(country => <option key={country.code} value={country.code}>{country.name}</option>)}
                    </select></label>
                    <label>City<input value={business.city} onChange={event => updateBusiness('city', event.target.value)} autoComplete="address-level2" maxLength={120} required /></label>
                  </div>
                  <label>Address<input value={business.address} onChange={event => updateBusiness('address', event.target.value)} autoComplete="street-address" maxLength={240} required /></label>
                  <label><span id={timezoneId}>Timezone</span><select aria-labelledby={timezoneId} value={business.timezone} onChange={event => updateBusiness('timezone', event.target.value)}>
                    {timezones.map(zone => <option key={zone} value={zone}>{zone}</option>)}
                  </select></label>
                  <div className="field">
                    <span>Brand logo <small>(optional)</small></span>
                    <div className="logo-upload">
                      {logoPreview && <img src={logoPreview} alt="Brand logo preview" width={48} height={48} />}
                      <label className="upload-button"><ImagePlus size={18} aria-hidden="true" /><span>{logo ? 'Change logo' : 'Choose an image'}<small>Up to 2 MB</small></span>
                        <input className="sr-only" type="file" aria-label={logo ? 'Change brand logo' : 'Choose brand logo'} accept={logoTypes.join(',')} onChange={event => {
                          chooseLogo(event.target.files?.[0])
                          event.target.value = ''
                        }} />
                      </label>
                      {logo && <button type="button" aria-label="Remove logo" onClick={() => { setLogo(undefined); setError('') }}><X size={18} /></button>}
                    </div>
                  </div>
                </>
              )}
              {step === 1 && <div className="guest-options">
                {guestOptions.map(({ id, name, description, Icon }) => {
                  const chosen = guestTypes.includes(id)
                  return (
                    <label key={id} className={chosen ? 'selected' : ''}>
                      <input className="sr-only" type="checkbox" checked={chosen} onChange={() => {
                        setGuestTypes(current => chosen ? current.filter(option => option !== id) : [...current, id])
                        setError('')
                      }} />
                      <span className="guest-icon"><Icon size={21} aria-hidden="true" /></span>
                      <span><strong>{name}</strong><small>{description}</small></span>
                      <span className="guest-check">{chosen && <Check size={15} aria-hidden="true" />}</span>
                    </label>
                  )
                })}
              </div>}
              {step === 2 && (
                <>
                  <label>Owner name<input autoComplete="name" value={owner.name} onChange={event => setOwner({ ...owner, name: event.target.value })} maxLength={120} required /></label>
                  <Pills name="extra-locations" label="How many extra locations do you have?" options={extraLocationOptions} value={owner.locations} update={locations => setOwner({ ...owner, locations })} />
                  <Pills name="referral-source" label="How did you hear about Turnly?" options={referralOptions} value={owner.referral} update={referral => setOwner({ ...owner, referral })} />
                  <label className="terms-checkbox">
                    <input type="checkbox" checked={owner.accepted} onChange={event => setOwner({ ...owner, accepted: event.target.checked })} required />
                    <span>I agree to the {termsUrl ? <a href={termsUrl} target="_blank" rel="noreferrer">Terms</a> : 'Terms'} and {privacyUrl ? <a href={privacyUrl} target="_blank" rel="noreferrer">Privacy Policy</a> : 'Privacy Policy'}.</span>
                  </label>
                </>
              )}
            </fieldset>
            <div className="wizard-actions">
              {step > 0 && <button className="button button-secondary" type="button" onClick={() => changeStep(step - 1)} disabled={pending}><ArrowLeft size={17} />Back</button>}
              <button className="button button-primary" type="submit" disabled={pending}>
                {pending ? 'Setting up your account…' : step === 2 ? 'Complete account setup' : 'Continue'}<ArrowRight size={17} />
              </button>
            </div>
          </form>
        </div>
      </div>
    </main>
  )
}
