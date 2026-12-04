// The small controls of the properties panel. Each writes one thing and says what is wrong with it before the service does:
// a duration or a date that the rules refuse is shown as an error and not written (spec D3, guide §7).
import { useState, type ReactNode } from 'react'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { slaDurationValid, taskDateValid } from '../../../domain/rules/definition'
import { APP_ID } from '../../../shared/constants/app'
import { TextInput } from '../../components/ui'

const fieldClass = 'w-full rounded-md border border-aura-border bg-aura-surface px-3 py-2 text-sm text-aura-text outline-none ring-1 ring-transparent focus:border-aura-primary focus:ring-aura-primary/20 text-aura-text outline-none focus:border-aura-secondary/50 focus:ring-2 focus:ring-aura-secondary/15 disabled:opacity-60'

export function Field({ label, hint, error, children }: { label: string; hint?: string | undefined; error?: string | undefined; children: ReactNode }) {
  return (
    <div className="mb-3">
      <span className="mb-1 block text-sm font-medium text-aura-text">{label}</span>
      {children}
      {error ? <p role="alert" className="mb-0 mt-1 text-xs text-aura-danger">{error}</p> : hint ? <p className="mb-0 mt-1 text-xs text-aura-muted">{hint}</p> : null}
    </div>
  )
}

export function Select({ label, value, options, disabled, hint, placeholder, onChange }: { label: string; value: string; options: { value: string; label: string }[]; disabled?: boolean; hint?: string | undefined; placeholder?: string; onChange: (value: string) => void }) {
  return (
    <div className="mb-3 text-sm">
      <label className="block">
        <span className="mb-1 block font-medium text-aura-text">{label}</span>
        <select className={fieldClass} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
          {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      {hint ? <p className="mb-0 mt-1 text-xs text-aura-muted">{hint}</p> : null}
    </div>
  )
}

export function Check({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="mb-3 flex items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  )
}

/**
 * A text value written when it passes `valid`, or when it is emptied (written as `null`). While it does not pass, the
 * user's text stays in the box with the error beside it and nothing is sent.
 */
function ValidatedText({ label, value, valid, errorText, hint, disabled, onWrite }: { label: string; value: string; valid: (text: string) => boolean; errorText: string; hint?: string; disabled?: boolean; onWrite: (value: string | null) => void }) {
  const [text, setText] = useState(value)
  const [error, setError] = useState(false)
  return (
    <Field label={label} hint={hint} error={error ? errorText : undefined}>
      <input
        className={fieldClass}
        aria-label={label}
        value={text}
        disabled={disabled}
        onChange={(event) => {
          const next = event.target.value
          setText(next)
          const trimmed = next.trim()
          if (trimmed === '') {
            setError(false)
            onWrite(null)
          } else if (valid(trimmed)) {
            setError(false)
            onWrite(trimmed)
          } else setError(true)
        }}
      />
    </Field>
  )
}

export function DateField(props: { label: string; value: string; disabled?: boolean; onWrite: (value: string | null) => void }) {
  const t = useT(APP_ID)
  return <ValidatedText {...props} valid={taskDateValid} errorText={t('editor.issue.TASK_SCHEDULE')} hint={t('editor.props.dateHint')} />
}

export function DurationField(props: { label: string; value: string; disabled?: boolean; onWrite: (value: string | null) => void }) {
  const t = useT(APP_ID)
  return <ValidatedText {...props} valid={slaDurationValid} errorText={t('editor.issue.SLA_DURATION')} hint={t('editor.props.durationHint')} />
}

/** Free text written as typed (a message name, a condition, a connector value). */
export function PlainText({ label, value, disabled, hint, onWrite }: { label: string; value: string; disabled?: boolean; hint?: string | undefined; onWrite: (value: string | null) => void }) {
  return (
    <Field label={label} hint={hint}>
      <input className={fieldClass} aria-label={label} value={value} disabled={disabled} onChange={(event) => onWrite(event.target.value.trim() === '' ? null : event.target.value)} />
    </Field>
  )
}

export { TextInput }
