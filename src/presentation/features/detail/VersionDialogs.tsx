// The dialogs of D2's version actions (spec D2): view (read-only diagram), clone to a new workflow, save as a starter,
// confirm archive or promote, and re-check. Each failure is shown in the dialog that made the call.
import { lazy, Suspense, useState, type FormEvent, type ReactNode } from 'react'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { suggestKey } from '../../../application/use-cases/newWorkflow'
import type { BpmnIssue } from '../../../domain/entities/definition'
import type { WorkflowProblem } from '../../../domain/entities/problem'
import { issueTextKey } from '../../../domain/rules/definition'
import { APP_ID } from '../../../shared/constants/app'
import { DangerButton, Dialog, PrimaryButton, SecondaryButton, TextInput } from '../../components/ui'
import { useDependencies } from '../../state/dependencies'
import UpgradePrompt from '../common/UpgradePrompt'
import { failureText } from './failure'
import { useClone, useSaveAsStarter, useVersion } from './queries'

// The viewer and bpmn-js are their own chunk (LLD §12.1): the list and the tabs load without them.
const BpmnViewer = lazy(() => import('../viewer/BpmnViewer'))

export function ViewDialog({ workflowId, versionId, title, onClose }: { workflowId: string; versionId: string; title: string; onClose: () => void }) {
  const t = useT(APP_ID)
  const version = useVersion(workflowId, versionId)
  return (
    <Dialog title={title} onClose={onClose} wide>
      {version.isError ? (
        <p role="alert" className="text-sm text-aura-danger">{t('detail.view.failed')}</p>
      ) : version.data ? (
        <Suspense fallback={<p className="text-sm text-aura-muted">{t('detail.view.loading')}</p>}>
          <BpmnViewer xml={version.data.bpmnXml} />
        </Suspense>
      ) : (
        <p className="text-sm text-aura-muted">{t('detail.view.loading')}</p>
      )}
      <div className="mt-3 flex justify-end">
        <SecondaryButton onClick={onClose}>{t('detail.close')}</SecondaryButton>
      </div>
    </Dialog>
  )
}

export function ConfirmDialog({ title, body, confirm, busy, error, onConfirm, onClose, danger }: { title: string; body: ReactNode; confirm: string; busy: boolean; error: string | null; danger?: boolean; onConfirm: () => void; onClose: () => void }) {
  const t = useT(APP_ID)
  return (
    <Dialog title={title} onClose={onClose}>
      <p className="m-0 text-sm text-aura-text">{body}</p>
      {error ? <p role="alert" className="mb-0 mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
      <div className="mt-4 flex justify-end gap-2">
        <SecondaryButton onClick={onClose}>{t('detail.cancel')}</SecondaryButton>
        {danger ? <DangerButton disabled={busy} onClick={onConfirm}>{confirm}</DangerButton> : <PrimaryButton disabled={busy} onClick={onConfirm}>{confirm}</PrimaryButton>}
      </div>
    </Dialog>
  )
}

export function CloneDialog({ workflowId, versionId, sourceName, onClose, onCloned }: { workflowId: string; versionId: string; sourceName: string; onClose: () => void; onCloned: (newWorkflowId: string) => void }) {
  const t = useT(APP_ID)
  const { readProblem, telemetry } = useDependencies()
  const clone = useClone(workflowId)
  const [name, setName] = useState(t('detail.clone.copyOf', { name: sourceName }))
  const [key, setKey] = useState(suggestKey(t('detail.clone.copyOf', { name: sourceName })))
  const [keyEdited, setKeyEdited] = useState(false)
  const [description, setDescription] = useState('')
  const [problem, setProblem] = useState<WorkflowProblem | null>(null)
  const [invalid, setInvalid] = useState(false)

  const changed = () => {
    clone.renewIntent()
    setProblem(null)
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (key.length === 0 || name.trim().length === 0) return setInvalid(true)
    setInvalid(false)
    clone.mutate(
      { versionId, clone: { newKey: key, newName: name.trim(), ...(description.trim() ? { newDescription: description.trim() } : {}) } },
      {
        onSuccess: (result) => {
          telemetry.done('clone')
          onCloned(result.workflowId)
        },
        onError: (error) => {
          telemetry.failed('clone', error)
          setProblem(readProblem(error) ?? { status: 0, code: '', message: '', fields: [], extras: {} })
        },
      },
    )
  }
  return (
    <Dialog title={t('detail.clone.title')} onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
        <TextInput label={t('detail.clone.name')} value={name} onChange={(v) => { setName(v); if (!keyEdited) setKey(suggestKey(v)); changed() }} />
        <TextInput label={t('detail.clone.key')} value={key} onChange={(v) => { setKey(v); setKeyEdited(true); changed() }} />
        <TextInput label={t('detail.clone.description')} value={description} onChange={(v) => { setDescription(v); changed() }} />
        {invalid ? <p role="alert" className="m-0 text-xs text-aura-danger">{t('detail.err.required')}</p> : null}
        {problem ? <p role="alert" className="m-0 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{failureText(problem, t)}{problem.code === 'PLAN_QUOTA_EXCEEDED' ? <UpgradePrompt /> : null}</p> : null}
        <div className="flex justify-end gap-2">
          <SecondaryButton onClick={onClose}>{t('detail.cancel')}</SecondaryButton>
          <PrimaryButton type="submit" disabled={clone.isPending}>{t('detail.clone.submit')}</PrimaryButton>
        </div>
      </form>
    </Dialog>
  )
}

export function StarterDialog({ versionId, defaultName, onClose, onSaved }: { versionId: string; defaultName: string; onClose: () => void; onSaved: (name: string) => void }) {
  const t = useT(APP_ID)
  const { readProblem, telemetry } = useDependencies()
  const save = useSaveAsStarter()
  const [name, setName] = useState(defaultName)
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [problem, setProblem] = useState<WorkflowProblem | null>(null)
  const [invalid, setInvalid] = useState(false)
  const changed = () => {
    save.renewIntent()
    setProblem(null)
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim().length === 0) return setInvalid(true)
    setInvalid(false)
    save.mutate(
      { versionId, name: name.trim(), category: category.trim(), description: description.trim() },
      {
        onSuccess: (starter) => {
          telemetry.done('save_starter')
          onSaved(starter.name)
        },
        onError: (error) => {
          telemetry.failed('save_starter', error)
          setProblem(readProblem(error) ?? { status: 0, code: '', message: '', fields: [], extras: {} })
        },
      },
    )
  }
  return (
    <Dialog title={t('detail.starter.title')} onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
        <p className="m-0 text-xs text-aura-muted">{t('detail.starter.copyNote')}</p>
        <TextInput label={t('detail.starter.name')} value={name} onChange={(v) => { setName(v); changed() }} />
        <TextInput label={t('detail.starter.category')} value={category} onChange={(v) => { setCategory(v.slice(0, 64)); changed() }} />
        <TextInput label={t('detail.starter.description')} value={description} onChange={(v) => { setDescription(v); changed() }} />
        {invalid ? <p role="alert" className="m-0 text-xs text-aura-danger">{t('detail.err.required')}</p> : null}
        {problem ? <p role="alert" className="m-0 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{failureText(problem, t)}</p> : null}
        <div className="flex justify-end gap-2">
          <SecondaryButton onClick={onClose}>{t('detail.cancel')}</SecondaryButton>
          <PrimaryButton type="submit" disabled={save.isPending}>{t('detail.starter.submit')}</PrimaryButton>
        </div>
      </form>
    </Dialog>
  )
}

export function IssuesDialog({ title, issues, onClose }: { title: string; issues: BpmnIssue[]; onClose: () => void }) {
  const t = useT(APP_ID)
  return (
    <Dialog title={title} onClose={onClose}>
      {issues.length === 0 ? (
        <p className="m-0 text-sm text-aura-text">{t('detail.recheck.clean')}</p>
      ) : (
        <ul className="m-0 list-disc pl-5 text-sm">
          {issues.map((issue, index) => {
            const key = issueTextKey(issue.code)
            return (
              <li key={`${issue.nodeId}-${issue.code}-${index}`} className={issue.severity === 'error' ? 'text-aura-danger' : 'text-aura-warning'}>
                <span className="font-medium">{issue.severity === 'error' ? t('detail.issue.error') : t('detail.issue.warning')}</span>
                {issue.nodeId ? ` ${issue.nodeId}:` : ':'} {key ? t(key) : issue.message}
              </li>
            )
          })}
        </ul>
      )}
      <div className="mt-3 flex justify-end">
        <SecondaryButton onClick={onClose}>{t('detail.close')}</SecondaryButton>
      </div>
    </Dialog>
  )
}
