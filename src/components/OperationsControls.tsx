import { ChevronDown, X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

export interface MenuItem {
  label: string
  action?: () => void
  to?: string
  external?: boolean
}

export function Menu({ label, icon, items, className = '' }: { label: string; icon?: ReactNode; items: MenuItem[]; className?: string }) {
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !ref.current?.contains(event.target)) ref.current?.removeAttribute('open')
    }
    window.addEventListener('pointerdown', outside)
    return () => window.removeEventListener('pointerdown', outside)
  }, [])
  const close = () => ref.current?.removeAttribute('open')
  return (
    <details className={'ops-menu ' + className} ref={ref} onKeyDown={event => {
      if (event.key === 'Escape' && ref.current?.open) {
        close()
        ref.current.querySelector('summary')?.focus()
      }
    }}>
      <summary>{icon}{label}<ChevronDown size={14} aria-hidden="true" /></summary>
      <div className="ops-menu-items">
        {items.map(item => item.to
          ? item.external
            ? <a key={item.label} href={item.to} target="_blank" rel="noopener noreferrer" onClick={close}>{item.label}</a>
            : <Link key={item.label} to={item.to} onClick={close}>{item.label}</Link>
          : <button key={item.label} type="button" onClick={() => { close(); item.action?.() }}>{item.label}</button>)}
      </div>
    </details>
  )
}

export function Modal({ title, children, close, closeLabel = 'Close dialog' }: {
  title: string; children: ReactNode; close: () => void; closeLabel?: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  return (
    <dialog ref={dialog} className="ops-modal" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); close() }}>
      <header><h2 id={titleId}>{title}</h2><button type="button" className="ops-icon" aria-label={closeLabel} onClick={close}><X size={20} /></button></header>
      {children}
    </dialog>
  )
}
