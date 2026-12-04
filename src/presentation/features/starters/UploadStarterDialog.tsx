// Upload a BPMN file as a starter (spec D5): name, category (at most 64), description and the file (at most 10 MB). A
// refused diagram is listed in the dialog, as in New workflow.
import { useState, type FormEvent } from 'react'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { BPMN_MAX_BYTES, DESCRIPTION_MAX, NAME_MAX } from '../../../application/use-cases/newWorkflow'
import type { WorkflowProblem } from '../../../domain/entities/problem'
import { APP_ID } from '../../../shared/constants/app'
import { Dialog, PrimaryButton, SecondaryButton, TextInput } from '../../components/ui'
import { useDependencies } from '../../state/dependencies'
import IssueList from '../common/IssueList'
import { failureText } from '../detail/failure'
import { useUploadStarter } from './queries'

type File = { xml: string; bytes: number }
type Errors = Partial<Record<'name' | 'category' | 'description' | 'file', 'required' | 'tooLong' | 'tooLarge'>>

export default function UploadStarterDialog({ onClose, onUploaded }: { onClose: () => void; onUploaded: (name: string) => void }) {
  const t = useT(APP_ID)
  const { readProblem, telemetry } = useDependencies()
  const upload = useUploadStarter()
  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [errors, setErrors] = useState<Errors>({})
  const [problem, setProblem] = useState<WorkflowProblem | null>(null)

  const changed = () => {
    upload.renewIntent()
    setProblem(null)
  }
  const message = (e: Errors[keyof Errors]) => (e === 'required' ? t('starters.err.required') : e === 'tooLong' ? t('starters.err.tooLong') : e === 'tooLarge' ? t('starters.err.tooLarge') : undefined)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const next: Errors = {}
    if (name.trim() === '') next.name = 'required'
    else if (name.trim().length > NAME_MAX) next.name = 'tooLong'
    if (category.length > 64) next.category = 'tooLong'
    if (description.length > DESCRIPTION_MAX) next.description = 'tooLong'
    if (!file || file.xml.trim() === '') next.file = 'required'
    else if (file.bytes > BPMN_MAX_BYTES) next.file = 'tooLarge'
    setErrors(next)
    if (Object.keys(next).length > 0 || !file) return
    setProblem(null)
    upload.mutate(
      { name: name.trim(), bpmnXml: file.xml, ...(category.trim() ? { category: category.trim() } : {}), ...(description.trim() ? { description: description.trim() } : {}) },
      {
        onSuccess: (starter) => {
          telemetry.done('upload_starter')
          onUploaded(starter.name)
        },
        onError: (error) => {
          telemetry.failed('upload_starter', error)
          setProblem(readProblem(error) ?? { status: 0, code: '', message: '', fields: [], extras: {} })
        },
      },
    )
  }

  const err = (field: keyof Errors) => (message(errors[field]) ? <p role="alert" className="mb-0 mt-1 text-xs text-aura-danger">{message(errors[field])}</p> : null)

  return (
    <Dialog title={t('starters.upload.title')} onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
        <div><TextInput label={t('starters.upload.name')} value={name} onChange={(v) => { setName(v); changed() }} />{err('name')}</div>
        <div><TextInput label={t('starters.upload.category')} value={category} onChange={(v) => { setCategory(v); changed() }} />{err('category')}</div>
        <div><TextInput label={t('starters.upload.description')} value={description} onChange={(v) => { setDescription(v); changed() }} />{err('description')}</div>
        <div>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-aura-text">{t('starters.upload.file')}</span>
            <input
              type="file"
              accept=".bpmn,.xml,text/xml"
              className="w-full rounded-md border border-aura-border bg-aura-surface px-3 py-2 text-sm text-aura-text outline-none ring-1 ring-transparent focus:border-aura-primary focus:ring-aura-primary/20"
              onChange={(event) => {
                const chosen = event.target.files?.[0]
                changed()
                if (!chosen) return setFile(null)
                void chosen.text().then((xml) => setFile({ xml, bytes: chosen.size }))
              }}
            />
          </label>
          <p className="mb-0 mt-1 text-xs text-aura-muted">{t('starters.upload.fileHint')}</p>
          {err('file')}
        </div>
        {problem?.code === 'BPMN_VALIDATION_FAILED' ? <IssueList fields={problem.fields} heading={t('starters.err.validation')} /> : null}
        {problem && problem.code !== 'BPMN_VALIDATION_FAILED' ? <p role="alert" className="m-0 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{problem.code === 'INVALID_BPMN_XML' ? t('starters.err.invalidXml') : failureText(problem, t)}</p> : null}
        <div className="flex justify-end gap-2">
          <SecondaryButton onClick={onClose}>{t('starters.cancel')}</SecondaryButton>
          <PrimaryButton type="submit" disabled={upload.isPending}>{t('starters.upload.submit')}</PrimaryButton>
        </div>
      </form>
    </Dialog>
  )
}
