// The dialogs of D4's writes (spec D4): a new module (blank or from a BPMN file), a new version (a copy of the active one or
// an uploaded file), and the archive refusal that names the workflows to change first. Each failure is shown where it happened.
import { useState, type FormEvent } from 'react'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { BPMN_MAX_BYTES, DESCRIPTION_MAX, NAME_MAX, suggestKey } from '../../../application/use-cases/newWorkflow'
import type { WorkflowProblem } from '../../../domain/entities/problem'
import { APP_ID } from '../../../shared/constants/app'
import { Dialog, PrimaryButton, SecondaryButton, TextInput } from '../../components/ui'
import { useDependencies } from '../../state/dependencies'
import IssueList from '../common/IssueList'
import { failureText } from '../detail/failure'
import { useAddVersion, useCreateModule } from './queries'

const NO_ANSWER: WorkflowProblem = { status: 0, code: '', message: '', fields: [], extras: {} }
type Source = 'blank' | 'upload'
type Picked = { xml: string; bytes: number }

/** The reason the service gave, in words: the module-specific codes first, then the shared ones. */
export function moduleFailure(problem: WorkflowProblem | null, t: ReturnType<typeof useT>): string {
  switch (problem?.code) {
    case 'MODULE_PROCESS_ID_CONFLICT':
      return t('modules.err.processTaken')
    case 'INVALID_BPMN_XML':
      return t('modules.err.invalidXml')
    case 'DRAFT_ALREADY_EXISTS':
      return t('modules.err.draftExists')
    case 'NO_ACTIVE_VERSION':
      return t('modules.err.noActive')
    case 'DRAFT_CONCURRENCY':
      return t('modules.err.concurrency')
    default:
      return failureText(problem, t)
  }
}

function FileInput({ onPick, label, hint }: { onPick: (p: Picked | null) => void; label: string; hint: string }) {
  return (
    <div>
      <label className="block text-sm">
        <span className="mb-1 block font-medium text-aura-text">{label}</span>
        <input
          type="file"
          accept=".bpmn,.xml,text/xml"
          className="w-full rounded-md border border-aura-border bg-aura-surface px-3 py-2 text-sm text-aura-text outline-none ring-1 ring-transparent focus:border-aura-primary focus:ring-aura-primary/20"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (!file) return onPick(null)
            void file.text().then((xml) => onPick({ xml, bytes: file.size }))
          }}
        />
      </label>
      <p className="mb-0 mt-1 text-xs text-aura-muted">{hint}</p>
    </div>
  )
}

export function NewModuleDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (moduleId: string) => void }) {
  const t = useT(APP_ID)
  const { blankBpmn, readProblem, telemetry } = useDependencies()
  const create = useCreateModule()
  const [source, setSource] = useState<Source>('blank')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [file, setFile] = useState<Picked | null>(null)
  const [error, setError] = useState<'name' | 'long' | 'file' | 'large' | null>(null)
  const [problem, setProblem] = useState<WorkflowProblem | null>(null)
  const changed = () => {
    create.renewIntent()
    setProblem(null)
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    const xml = source === 'upload' ? (file?.xml ?? '') : blankBpmn(trimmed, suggestKey(trimmed) || 'module')
    const bytes = source === 'upload' ? (file?.bytes ?? 0) : xml.length
    const next = trimmed === '' ? 'name' : trimmed.length > NAME_MAX || description.length > DESCRIPTION_MAX ? 'long' : xml.trim() === '' ? 'file' : bytes > BPMN_MAX_BYTES ? 'large' : null
    setError(next)
    if (next) return
    create.mutate(
      { name: trimmed, bpmnXml: xml, ...(description.trim() ? { description: description.trim() } : {}) },
      {
        onSuccess: (result) => {
          telemetry.done('create_module')
          onCreated(result.moduleId)
        },
        onError: (e) => {
          telemetry.failed('create_module', e)
          setProblem(readProblem(e) ?? NO_ANSWER)
        },
      },
    )
  }
  const errorText = error === 'name' ? t('modules.err.required') : error === 'long' ? t('modules.err.tooLong') : error === 'file' ? t('modules.err.fileRequired') : error === 'large' ? t('modules.err.tooLarge') : null
  return (
    <Dialog title={t('modules.new.title')} onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
        <fieldset className="flex gap-4 border-0 p-0 text-sm">
          <legend className="mb-1 font-medium">{t('modules.new.source')}</legend>
          {(['blank', 'upload'] as const).map((value) => (
            <label key={value} className="flex items-center gap-1.5">
              <input type="radio" name="module-source" checked={source === value} onChange={() => { setSource(value); changed() }} />
              {value === 'blank' ? t('modules.new.blank') : t('modules.new.upload')}
            </label>
          ))}
        </fieldset>
        <TextInput label={t('modules.new.name')} value={name} onChange={(v) => { setName(v); changed() }} />
        <TextInput label={t('modules.new.description')} value={description} onChange={(v) => { setDescription(v); changed() }} />
        {source === 'upload' ? <FileInput label={t('modules.new.file')} hint={t('modules.new.fileHint')} onPick={(p) => { setFile(p); changed() }} /> : null}
        {errorText ? <p role="alert" className="m-0 text-xs text-aura-danger">{errorText}</p> : null}
        {problem?.code === 'BPMN_VALIDATION_FAILED' ? <IssueList fields={problem.fields} heading={t('modules.err.validation')} /> : null}
        {problem && problem.code !== 'BPMN_VALIDATION_FAILED' ? <p role="alert" className="m-0 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{moduleFailure(problem, t)}</p> : null}
        <div className="flex justify-end gap-2">
          <SecondaryButton onClick={onClose}>{t('modules.cancel')}</SecondaryButton>
          <PrimaryButton type="submit" disabled={create.isPending}>{t('modules.new.submit')}</PrimaryButton>
        </div>
      </form>
    </Dialog>
  )
}

export function NewVersionDialog({ moduleId, onClose, onAdded }: { moduleId: string; onClose: () => void; onAdded: () => void }) {
  const t = useT(APP_ID)
  const { readProblem, telemetry } = useDependencies()
  const add = useAddVersion(moduleId)
  const [source, setSource] = useState<'copy' | 'upload'>('copy')
  const [file, setFile] = useState<Picked | null>(null)
  const [error, setError] = useState<'file' | 'large' | null>(null)
  const [problem, setProblem] = useState<WorkflowProblem | null>(null)
  const changed = () => {
    add.renewIntent()
    setProblem(null)
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const next = source === 'upload' ? (!file || file.xml.trim() === '' ? 'file' : file.bytes > BPMN_MAX_BYTES ? 'large' : null) : null
    setError(next)
    if (next) return
    add.mutate(source === 'upload' && file ? { bpmnXml: file.xml } : {}, {
      onSuccess: () => {
        telemetry.done('add_module_version')
        onAdded()
      },
      onError: (e) => {
        telemetry.failed('add_module_version', e)
        setProblem(readProblem(e) ?? NO_ANSWER)
      },
    })
  }
  return (
    <Dialog title={t('modules.version.title')} onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
        <fieldset className="flex flex-col gap-1 border-0 p-0 text-sm">
          <legend className="mb-1 font-medium">{t('modules.version.source')}</legend>
          <label className="flex items-center gap-1.5"><input type="radio" name="version-source" checked={source === 'copy'} onChange={() => { setSource('copy'); changed() }} />{t('modules.version.copy')}</label>
          <label className="flex items-center gap-1.5"><input type="radio" name="version-source" checked={source === 'upload'} onChange={() => { setSource('upload'); changed() }} />{t('modules.version.upload')}</label>
        </fieldset>
        {source === 'upload' ? <FileInput label={t('modules.new.file')} hint={t('modules.version.fileHint')} onPick={(p) => { setFile(p); changed() }} /> : null}
        {error ? <p role="alert" className="m-0 text-xs text-aura-danger">{error === 'file' ? t('modules.err.fileRequired') : t('modules.err.tooLarge')}</p> : null}
        {problem?.code === 'BPMN_VALIDATION_FAILED' ? <IssueList fields={problem.fields} heading={t('modules.err.validation')} /> : null}
        {problem && problem.code !== 'BPMN_VALIDATION_FAILED' ? <p role="alert" className="m-0 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{moduleFailure(problem, t)}</p> : null}
        <div className="flex justify-end gap-2">
          <SecondaryButton onClick={onClose}>{t('modules.cancel')}</SecondaryButton>
          <PrimaryButton type="submit" disabled={add.isPending}>{t('modules.version.submit')}</PrimaryButton>
        </div>
      </form>
    </Dialog>
  )
}
