// One secret field of one connector (D6, LLD §7.8). The value is write-only and never held where React or a cache could keep
// it: the input is uncontrolled, the value is read once when the form is sent, goes through the adapter in one call (not a
// mutation, whose variables the query cache would keep), and the box and the local copy are emptied whether the call
// succeeded or not. The service never says which fields are set (WF-FE-Q12), so every field offers "Replace".
import { useRef, useState, type FormEvent } from 'react'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { WorkflowProblem } from '../../../domain/entities/problem'
import { APP_ID } from '../../../shared/constants/app'
import { AccentButton, DangerButton, PrimaryButton, SecondaryButton } from '../../components/ui'
import { useDependencies } from '../../state/dependencies'
import { ConfirmDialog } from '../detail/VersionDialogs'

const NO_ANSWER: WorkflowProblem = { status: 0, code: '', message: '', fields: [], extras: {} }

type Outcome = { kind: 'saved' } | { kind: 'removed' } | { kind: 'failed'; problem: WorkflowProblem }

export default function CredentialField({ connectorType, connectorName, fieldName, canManage, onDone }: { connectorType: string; connectorName: string; fieldName: string; canManage: boolean; onDone: (message: string) => void }) {
  const t = useT(APP_ID)
  const { credentials, readProblem, telemetry } = useDependencies()
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [failure, setFailure] = useState<WorkflowProblem | null>(null)
  const [empty, setEmpty] = useState(false)

  const close = () => {
    if (input.current) input.current.value = ''
    setOpen(false)
    setEmpty(false)
  }

  const send = async (event: FormEvent) => {
    event.preventDefault()
    const box = input.current
    let value = box?.value ?? ''
    if (value.trim() === '') return setEmpty(true)
    setEmpty(false)
    setFailure(null)
    setBusy(true)
    let outcome: Outcome
    try {
      await credentials.write({ connectorType, fieldName, value })
      outcome = { kind: 'saved' }
      telemetry.done('write_credential')
    } catch (error) {
      // Only the action and how it ended are counted: never the connector, the field or the value.
      telemetry.failed('write_credential', error)
      outcome = { kind: 'failed', problem: readProblem(error) ?? NO_ANSWER }
    } finally {
      // Success or failure, no copy of the secret outlives this call.
      value = ''
      if (box) box.value = ''
      setBusy(false)
    }
    if (outcome.kind === 'saved') {
      close()
      onDone(t('connectors.saved', { field: fieldName, connector: connectorName }))
    } else if (outcome.kind === 'failed') setFailure(outcome.problem)
  }

  const remove = async () => {
    setBusy(true)
    try {
      await credentials.revoke(connectorType, fieldName)
      telemetry.done('revoke_credential')
      setConfirming(false)
      setFailure(null)
      onDone(t('connectors.removed', { field: fieldName, connector: connectorName }))
    } catch (error) {
      telemetry.failed('revoke_credential', error)
      setFailure(readProblem(error) ?? NO_ANSWER)
    } finally {
      setBusy(false)
    }
  }

  const failureText = (p: WorkflowProblem | null): string | null => {
    if (!p) return null
    if (p.status === 0 || p.status === 503) return t('connectors.err.unavailable')
    if (p.status === 400) return t('connectors.err.invalid')
    if (p.status === 403) return t('connectors.err.forbidden')
    return t('connectors.err.generic', { code: p.code || String(p.status) })
  }

  return (
    <li className="border-t border-aura-border py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{fieldName}</span>
        {canManage ? (
          <div className="flex gap-2">
            <AccentButton ariaLabel={t('connectors.replaceNamed', { field: fieldName, connector: connectorName })} onClick={() => { setFailure(null); setOpen(true) }}>{t('connectors.replace')}</AccentButton>
            <DangerButton ariaLabel={t('connectors.removeNamed', { field: fieldName, connector: connectorName })} onClick={() => { setFailure(null); setConfirming(true) }}>{t('connectors.remove')}</DangerButton>
          </div>
        ) : null}
      </div>
      {open ? (
        <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={(e) => void send(e)} noValidate>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{t('connectors.valueLabel', { field: fieldName })}</span>
            <input ref={input} type="password" autoComplete="off" spellCheck={false} data-1p-ignore className="w-72 rounded-md border border-aura-border bg-aura-surface px-3 py-2 text-sm text-aura-text outline-none ring-1 ring-transparent focus:border-aura-primary focus:ring-aura-primary/20" />
          </label>
          <PrimaryButton type="submit" disabled={busy}>{t('connectors.save')}</PrimaryButton>
          <SecondaryButton onClick={close}>{t('connectors.cancel')}</SecondaryButton>
          <p className="m-0 w-full text-xs text-aura-muted">{t('connectors.writeOnly')}</p>
          {empty ? <p role="alert" className="m-0 w-full text-xs text-aura-danger">{t('connectors.err.empty')}</p> : null}
        </form>
      ) : null}
      {failure && !confirming ? <p role="alert" className="mb-0 mt-2 rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800">{failureText(failure)}</p> : null}
      {confirming ? (
        <ConfirmDialog title={t('connectors.removeTitle', { field: fieldName })} body={t('connectors.removeBody')} confirm={t('connectors.remove')} danger busy={busy} error={failureText(failure)} onConfirm={() => void remove()} onClose={() => setConfirming(false)} />
      ) : null}
    </li>
  )
}
