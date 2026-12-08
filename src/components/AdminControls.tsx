import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function AdminDrawer({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  return <dialog ref={dialog} className="ops-modal admin-drawer" aria-labelledby={id} onCancel={event => { event.preventDefault(); close() }}>
    <header><h2 id={id}>{title}</h2><button type="button" className="ops-icon" onClick={close} aria-label="Close drawer"><X size={19} /></button></header>
    {children}
  </dialog>
}

export function QueryStatus({ error, refresh, loading }: { error?: boolean; refresh: () => void; loading: boolean }) {
  if (error) return <div className="ops-error" role="alert">We couldn’t load this data.<button type="button" onClick={refresh}>Retry</button></div>
  if (loading) return <p className="admin-empty" role="status">Loading…</p>
  return null
}

export function AdminForm({ children, submit, close, label = 'Save changes' }: {
  children: ReactNode; submit: (fields: FormData) => Promise<void>; close?: () => void; label?: string
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const busy = useRef(false)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current) return
    busy.current = true
    setPending(true)
    setError('')
    try {
      await submit(new FormData(event.currentTarget))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'We couldn’t save your changes.')
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return <form className="ops-form admin-form" onSubmit={save}>
    {error && <div className="ops-error" role="alert">{error}</div>}
    <fieldset disabled={pending}>{children}</fieldset>
    <div className="admin-form-actions">
      {close && <button type="button" className="ops-button" disabled={pending} onClick={close}>Cancel</button>}
      <button type="submit" className="ops-button ops-primary" disabled={pending}>{pending ? 'Saving…' : label}</button>
    </div>
  </form>
}
