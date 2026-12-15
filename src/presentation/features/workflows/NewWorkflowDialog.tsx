// The New workflow dialog (LLD §7.1): a blank canvas, a starter, or an uploaded BPMN file. The limits the service states
// are checked first; what the service refuses is shown here as it comes: a taken key on the key field, the diagram's
// problems as a list, the plan limit as a prompt, and a 503 as "nothing was saved".
import { useState, type FormEvent } from 'react'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { checkNewWorkflow, suggestKey, type NewWorkflowErrors, type NewWorkflowField } from '../../../application/use-cases/newWorkflow'
import type { WorkflowProblem } from '../../../domain/entities/problem'
import { APP_ID } from '../../../shared/constants/app'
import IssueList from '../common/IssueList'
import UpgradePrompt from '../common/UpgradePrompt'
import { Dialog, PrimaryButton, SecondaryButton, TextInput } from '../../components/ui'
import { useDependencies } from '../../state/dependencies'
import { useCreateWorkflow, useStarters } from './queries'

type Source = 'blank' | 'starter' | 'upload'
type Upload = { name: string; xml: string; bytes: number }

const fieldClass = 'w-full rounded-md border border-aura-border bg-aura-surface px-3 py-2 text-sm text-aura-text outline-none ring-1 ring-transparent focus:border-aura-primary focus:ring-aura-primary/20 text-aura-text outline-none focus:border-aura-secondary/50 focus:ring-2 focus:ring-aura-secondary/15'

export default function NewWorkflowDialog({ starterId = '', onClose, onCreated }: { starterId?: string; onClose: () => void; onCreated: (workflowId: string) => void }) {
  const t = useT(APP_ID)
  const { blankBpmn, readProblem, telemetry } = useDependencies()
  const create = useCreateWorkflow()
  const [source, setSource] = useState<Source>(starterId ? 'starter' : 'blank')
  const [name, setName] = useState('')
  const [key, setKey] = useState('')
  const [keyEdited, setKeyEdited] = useState(false)
  const [description, setDescription] = useState('')
  const [chosenStarter, setChosenStarter] = useState(starterId)
  const [upload, setUpload] = useState<Upload | null>(null)
  const [errors, setErrors] = useState<NewWorkflowErrors>({})
  const [problem, setProblem] = useState<WorkflowProblem | null>(null)
  const starters = useStarters(source === 'starter')

  // A changed form is a new intent: the next submit gets a new Idempotency-Key (a changed body under an old key is refused).
  const edited = () => {
    create.renewIntent()
    setProblem(null)
  }
  const fieldError = (field: NewWorkflowField): string | undefined => {
    const code = errors[field]
    if (problem?.code === 'DUPLICATE_TEMPLATE_KEY' && field === 'key') return t('list.err.duplicateKey')
    if (problem?.code === 'INVALID_BPMN_XML' && field === 'file') return t('list.err.invalidXml')
    if (problem?.code === 'PAYLOAD_TOO_LARGE' && field === 'file') return t('list.err.tooLarge')
    if (code === 'required') return t('list.err.required')
    if (code === 'tooLong') return t('list.err.tooLong')
    if (code === 'tooLarge') return t('list.err.tooLarge')
    if (code === 'invalidKey') return t('list.err.invalidKey')
    return undefined
  }

  const bpmnFor = (): { xml: string; bytes: number } => {
    if (source === 'upload') return { xml: upload?.xml ?? '', bytes: upload?.bytes ?? 0 }
    if (source === 'starter') {
      const xml = starters.data?.items.find((item) => item.id === chosenStarter)?.bpmnXml ?? ''
      return { xml, bytes: new Blob([xml]).size }
    }
    const xml = blankBpmn(name.trim(), key)
    return { xml, bytes: new Blob([xml]).size }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const bpmn = bpmnFor()
    const check = checkNewWorkflow({ key, name, description, bpmnXml: bpmn.xml, bpmnBytes: bpmn.bytes })
    if (!check.ok) {
      setErrors(check.errors)
      return
    }
    setErrors({})
    setProblem(null)
    create.mutate(check.value, {
      onSuccess: (result) => {
        telemetry.done('create')
        onCreated(result.workflowId)
      },
      onError: (error) => {
        telemetry.failed('create', error)
        setProblem(readProblem(error) ?? { status: 0, code: '', message: '', fields: [], extras: {} })
      },
    })
  }

  const summary = problem && !['DUPLICATE_TEMPLATE_KEY', 'INVALID_BPMN_XML', 'PAYLOAD_TOO_LARGE', 'BPMN_VALIDATION_FAILED'].includes(problem.code) ? problemSummary(problem, t) : null

  return (
    <Dialog title={t('list.new.title')} onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
        <fieldset className="flex flex-wrap gap-4 border-0 p-0 text-sm">
          <legend className="mb-1 font-medium text-aura-text">{t('list.new.source')}</legend>
          {(['blank', 'starter', 'upload'] as const).map((value) => (
            <label key={value} className="flex items-center gap-1.5">
              <input
                type="radio"
                name="source"
                checked={source === value}
                onChange={() => {
                  setSource(value)
                  edited()
                }}
              />
              {value === 'blank' ? t('list.new.source.blank') : value === 'starter' ? t('list.new.source.starter') : t('list.new.source.upload')}
            </label>
          ))}
        </fieldset>

        <Field error={fieldError('name')}>
          <TextInput
            label={t('list.new.name')}
            value={name}
            onChange={(value) => {
              setName(value)
              if (!keyEdited) setKey(suggestKey(value))
              edited()
            }}
          />
        </Field>
        <Field error={fieldError('key')} hint={t('list.new.keyHint')}>
          <TextInput
            label={t('list.new.key')}
            value={key}
            onChange={(value) => {
              setKey(value)
              setKeyEdited(true)
              edited()
            }}
          />
        </Field>
        <Field error={fieldError('description')}>
          <TextInput
            label={t('list.new.description')}
            value={description}
            onChange={(value) => {
              setDescription(value)
              edited()
            }}
          />
        </Field>

        {source === 'starter' ? (
          <Field error={fieldError('file')}>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-aura-text">{t('list.new.starter')}</span>
              <select
                className={fieldClass}
                value={chosenStarter}
                onChange={(event) => {
                  setChosenStarter(event.target.value)
                  edited()
                }}
              >
                <option value="">{t('list.new.starterNone')}</option>
                {(starters.data?.items ?? []).map((starter) => (
                  <option key={starter.id} value={starter.id}>
                    {starter.name}
                  </option>
                ))}
              </select>
            </label>
            {starters.isError ? <p role="alert" className="mt-1 text-xs text-aura-danger">{t('list.new.startersFailed')}</p> : null}
          </Field>
        ) : null}

        {source === 'upload' ? (
          <Field error={fieldError('file')} hint={t('list.new.fileHint')}>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-aura-text">{t('list.new.file')}</span>
              <input
                type="file"
                accept=".bpmn,.xml,text/xml"
                className={fieldClass}
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  edited()
                  if (!file) return setUpload(null)
                  void file.text().then((xml) => {
                    setUpload({ name: file.name, xml, bytes: file.size })
                    if (!name) {
                      const base = file.name.replace(/\.(bpmn|xml)$/i, '')
                      setName(base)
                      if (!keyEdited) setKey(suggestKey(base))
                    }
                  })
                }}
              />
            </label>
          </Field>
        ) : null}

        {problem?.code === 'BPMN_VALIDATION_FAILED' ? <IssueList fields={problem.fields} heading={t('list.err.validation')} /> : null}
        {summary ? (
          <p role="alert" className="m-0 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {summary}
            {problem?.code === 'PLAN_QUOTA_EXCEEDED' ? <UpgradePrompt /> : null}
            {problem?.traceId ? <span className="mt-1 block text-xs">{t('list.err.trace', { trace: problem.traceId })}</span> : null}
          </p>
        ) : null}

        <div className="flex justify-end gap-2">
          <SecondaryButton onClick={onClose}>{t('list.new.cancel')}</SecondaryButton>
          <PrimaryButton type="submit" disabled={create.isPending}>
            {create.isPending ? t('list.new.creating') : t('list.new.submit')}
          </PrimaryButton>
        </div>
      </form>
    </Dialog>
  )
}

function Field({ children, error, hint }: { children: React.ReactNode; error?: string | undefined; hint?: string }) {
  return (
    <div>
      {children}
      {error ? (
        <p role="alert" className="mb-0 mt-1 text-xs text-aura-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="mb-0 mt-1 text-xs text-aura-muted">{hint}</p>
      ) : null}
    </div>
  )
}

type Translate = ReturnType<typeof useT>

function problemSummary(problem: WorkflowProblem, t: Translate): string {
  if (problem.code === 'PLAN_QUOTA_EXCEEDED') return t('list.err.quota', { limit: problem.extras.limit ?? 0, current: problem.extras.currentCount ?? 0 })
  if (problem.code === 'IDEMPOTENCY_KEY_REPLAY' || problem.code === 'IDEMPOTENCY_REQUEST_IN_PROGRESS') return t('list.err.inProgress')
  if (problem.code === 'DENY_TENANT_READ_ONLY') return t('list.err.readOnly')
  if (problem.status === 403) return t('list.err.forbidden')
  if (problem.status === 503 || problem.status === 0) return t('list.err.unavailable')
  return t('list.err.generic', { code: problem.code || String(problem.status) })
}
