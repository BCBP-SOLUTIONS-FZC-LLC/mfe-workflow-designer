import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useFocusTrap } from '../../shared/hooks/useFocusTrap'
import { input as fieldClass } from './styles'


export function PageHeader({
  title,
  section,
  subtitle,
  actions,
}: {
  title: string
  section?: string
  subtitle?: string
  actions?: ReactNode
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="m-0 flex flex-wrap items-baseline text-xl font-semibold text-aura-text">
          <span>{title}</span>
          {section ? (
            <>
              <span className="mx-1.5 text-xs font-normal text-aura-muted" aria-hidden>
                &gt;
              </span>
              <span className="text-sm font-medium text-aura-muted">{section}</span>
            </>
          ) : null}
        </h1>
        {subtitle ? <p className="mt-1 max-w-3xl text-sm text-aura-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}

export function Panel({ title, children, actions, className = '' }: { title?: string; children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section className={`rounded-[18px] border border-white/70 bg-aura-surface p-5 shadow-dash ${className}`}>
      {title || actions ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title ? <h2 className="m-0 text-base font-bold text-aura-text">{title}</h2> : <span />}
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  )
}

const tones = {
  neutral: 'border-aura-border bg-aura-hover text-aura-muted',
  pink: 'border-pink-200 bg-pink-50 text-pink-700',
  green: 'border-green-200 bg-green-50 text-green-800',
  amber: 'border-amber-200 bg-amber-50 text-amber-900',
  red: 'border-red-200 bg-red-50 text-red-700',
  blue: 'border-sky-200 bg-sky-50 text-sky-800',
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: keyof typeof tones }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${tones[tone]}`}>
      {children}
    </span>
  )
}

export function PrimaryButton({
  children,
  onClick,
  type = 'button',
  disabled,
}: {
  children: ReactNode
  onClick?: () => void
  type?: 'button' | 'submit'
  disabled?: boolean
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="rounded-lg bg-aura-primary px-4 py-2 text-sm font-semibold text-white shadow-login-btn hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {children}
    </button>
  )
}

/** Add citation, Ask AI, Replace, Export: the shell's accent fill. */
export function AccentButton({
  children,
  onClick,
  disabled,
  ariaLabel,
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  ariaLabel?: string
}) {
  return (
    <button type="button" aria-label={ariaLabel} onClick={onClick} disabled={disabled} className="cursor-pointer rounded-lg border border-[var(--shell-accent-bg,#2a7d62)] bg-[var(--shell-accent-bg,#2a7d62)] px-3.5 py-2 text-sm font-medium text-white hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60">
      {children}
    </button>
  )
}

/** A destructive action (Delete, Remove): the shell's danger fill. */
export function DangerButton({
  children,
  onClick,
  disabled,
  ariaLabel,
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  ariaLabel?: string
}) {
  return (
    <button type="button" aria-label={ariaLabel} onClick={onClick} disabled={disabled} className="cursor-pointer rounded-lg border border-[var(--shell-danger-bg,#d62d63)] bg-[var(--shell-danger-bg,#d62d63)] px-3.5 py-2 text-sm font-medium text-white hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60">
      {children}
    </button>
  )
}

export function SecondaryButton({
  children,
  onClick,
  disabled,
  ariaLabel,
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  ariaLabel?: string
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
      disabled={disabled}
      className="rounded-lg border border-aura-border bg-aura-surface px-3 py-2 text-sm font-medium text-aura-text hover:bg-aura-hover disabled:cursor-not-allowed disabled:opacity-50"
    >
      {children}
    </button>
  )
}

export function TextInput({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-aura-text">{label}</span>
      <input className={fieldClass} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

export function SelectInput({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-aura-text">{label}</span>
      <select className={fieldClass} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}

/**
 * A modal dialog: drawn in the document body, with everything else on the page inert while it is open (so it is out of the
 * tab order and the accessibility tree, as `aria-modal` promises), focus kept inside and returned on close.
 */
export function Dialog({ title, children, onClose, wide = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  // Declared before the focus trap on purpose: cleanups run in this order, so the page is live again before focus goes back to it.
  useEffect(() => {
    const mine = layer.current
    const others = [...document.body.children].filter((node): node is HTMLElement => node instanceof HTMLElement && node !== mine && !node.hasAttribute('inert'))
    for (const node of others) node.setAttribute('inert', '')
    return () => {
      for (const node of others) node.removeAttribute('inert')
    }
  }, [])
  useFocusTrap(ref, onClose)
  return createPortal(
    <div ref={layer} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`max-h-[90dvh] w-full ${wide ? 'max-w-4xl' : 'max-w-md'} overflow-y-auto rounded-[18px] border border-aura-border bg-aura-surface p-5 text-aura-text shadow-lg`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 className="m-0 text-base font-semibold text-aura-text">{title}</h2>
        <div className="mt-3">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

export function statusTone(status: string): keyof typeof tones {
  if (status === 'published') return 'green'
  if (status === 'archived') return 'neutral'
  if (status === 'invalid') return 'red'
  if (status === 'valid') return 'green'
  if (status === 'draft') return 'amber'
  return 'blue'
}
