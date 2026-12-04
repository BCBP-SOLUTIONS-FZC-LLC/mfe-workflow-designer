// The editor in module mode (LLD §7.3, spec D4): the same canvas and properties panel, for a module's diagram, where a lane
// may stay open (no department) for the calling workflow to choose. The Definition Service has no route that saves edits to a
// module draft: the only write is `POST /modules/:id/versions` with the whole BPMN, which creates the draft. So there is no
// autosave and no live validation here: edit, then "Save as a new version" (the service validates it as a module and a
// refusal is listed), then publish from the module's page. While a draft exists it cannot be replaced from here.
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { useRouteTemplate, useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { workflowBase } from '../../application/queries/paths'
import { canChangeModule } from '../../application/queries/moduleList'
import type { BpmnIssue } from '../../domain/entities/definition'
import type { ElementView } from '../../domain/entities/element'
import type { WorkflowProblem } from '../../domain/entities/problem'
import { APP_ID } from '../../shared/constants/app'
import { PrimaryButton } from '../components/ui'
import type { CanvasHandle } from '../features/editor/DiagramCanvas'
import AddElementBar from '../features/editor/AddElementBar'
import ProblemsPanel from '../features/editor/ProblemsPanel'
import PropertiesPanel from '../features/editor/PropertiesPanel'
import { useAllowedElements, useLossyContent } from '../features/editor/queries'
import { moduleFailure } from '../features/modules/ModuleDialogs'
import { useAddVersion, useModule, useModuleVersion, useModuleVersions } from '../features/modules/queries'
import { useDependencies } from '../state/dependencies'
import type { AppShellOutletContext } from '../state/outletContext'

const DiagramCanvas = lazy(() => import('../features/editor/DiagramCanvas'))
const NO_ANSWER: WorkflowProblem = { status: 0, code: '', message: '', fields: [], extras: {} }

export default function ModuleEditorPage() {
  useRouteTemplate('/t/:slug/workflows/modules/:moduleId/edit')
  const t = useT(APP_ID)
  const { moduleId = '' } = useParams()
  const listBase = `${workflowBase(useLocation().pathname)}/modules`
  const module = useModule(moduleId)
  const versions = useModuleVersions(moduleId, 1)
  // The version shown: a draft if there is one (read only: it cannot be replaced), else the one a new version is made from.
  const draft = versions.data?.items.find((v) => v.status === 'DRAFT')
  const sourceId = draft?.id ?? module.data?.activeVersionId ?? versions.data?.items[0]?.id
  const source = useModuleVersion(moduleId, sourceId)
  const allowed = useAllowedElements()
  const lossy = useLossyContent(source.data?.bpmnXml)

  if (module.isError || versions.isError || source.isError) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p className="m-0">{t('modules.edit.loadFailed')}</p>
        <div className="mt-2"><Link to={`${listBase}/${moduleId}`} className="rounded-lg border border-aura-border bg-aura-surface px-3 py-2 text-sm font-medium text-aura-text no-underline hover:bg-aura-hover">{t('modules.back')}</Link></div>
      </div>
    )
  }
  if (!module.data || !versions.data || (sourceId && !source.data) || lossy.data === undefined && source.data) return <p className="text-sm text-aura-muted" aria-busy>{t('modules.loading')}</p>
  if (!source.data) return <p className="text-sm text-aura-muted">{t('modules.edit.nothing')}</p>

  return <ModuleWorkspace moduleId={moduleId} listBase={listBase} name={module.data.name} scope={module.data.scope} xml={source.data.bpmnXml} hasDraft={draft !== undefined} lossy={lossy.data ?? []} allowed={allowed.data} allowedFailed={allowed.isError} />
}

function ModuleWorkspace({ moduleId, listBase, name, scope, xml, hasDraft, lossy, allowed, allowedFailed }: { moduleId: string; listBase: string; name: string; scope: string; xml: string; hasDraft: boolean; lossy: string[]; allowed: string[] | undefined; allowedFailed: boolean }) {
  const t = useT(APP_ID)
  const navigate = useNavigate()
  const { readOnly } = useOutletContext<AppShellOutletContext>()
  const { readProblem, telemetry } = useDependencies()
  const add = useAddVersion(moduleId)
  const canvas = useRef<CanvasHandle>(null)
  const latest = useRef(xml)
  const [dirty, setDirty] = useState(false)
  const [selection, setSelection] = useState<ElementView | null>(null)
  const [canvasError, setCanvasError] = useState<string | null>(null)
  const [problem, setProblem] = useState<WorkflowProblem | null>(null)

  const editable = !readOnly && canChangeModule({ scope }) && !hasDraft && lossy.length === 0 && canvasError === null && !allowedFailed && allowed !== undefined

  // Leaving with unsaved edits asks first: nothing here is saved by itself.
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const save = async () => {
    setProblem(null)
    try {
      // Awaited, not given callbacks: the refetch that follows a save makes the new draft the version shown, which unmounts
      // this workspace before a callback passed to `mutate` would run.
      await add.mutateAsync({ bpmnXml: latest.current })
      telemetry.done('add_module_version')
      setDirty(false)
      navigate(`${listBase}/${moduleId}`, { state: { notice: t('modules.edit.saved') } })
    } catch (e) {
      telemetry.failed('add_module_version', e)
      setProblem(readProblem(e) ?? NO_ANSWER)
    }
  }

  const issues: BpmnIssue[] | null = problem?.code === 'BPMN_VALIDATION_FAILED' ? problem.fields.map((f) => ({ nodeId: f.name, code: f.code ?? problem.code, severity: 'error' as const, message: f.reason })) : null

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to={`${listBase}/${moduleId}`} className="mb-2 inline-block text-sm text-aura-ink no-underline">{t('modules.back')}</Link>
          <h1 className="m-0 text-xl font-semibold">{t('modules.edit.title', { name })}</h1>
          <p className="mb-0 mt-1 max-w-2xl text-xs text-aura-muted">{t('modules.edit.note')}</p>
        </div>
        {editable ? (
          <div className="flex flex-col items-end gap-2">
            <p role="status" aria-live="polite" className="m-0 text-sm text-aura-muted">{dirty ? t('modules.edit.unsaved') : t('modules.edit.clean')}</p>
            <PrimaryButton disabled={!dirty || add.isPending} onClick={() => void save()}>{t('modules.edit.save')}</PrimaryButton>
          </div>
        ) : null}
      </div>
      {hasDraft ? <p role="alert" className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{t('modules.edit.draftExists')}</p> : null}
      {!canChangeModule({ scope }) ? <p className="mb-3 text-sm text-aura-muted">{t('modules.platformReadOnly')}</p> : null}
      {lossy.length > 0 ? (
        <div role="alert" className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="m-0 font-medium">{t('editor.lossy.title')}</p>
          <p className="mb-0 mt-1">{t('editor.lossy.body')}</p>
        </div>
      ) : null}
      {canvasError ? <p role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{t('editor.canvasFailed')}</p> : null}
      {allowedFailed ? <p role="alert" className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{t('editor.allowedFailed')}</p> : null}
      {problem && problem.code !== 'BPMN_VALIDATION_FAILED' ? <p role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{moduleFailure(problem, t)}</p> : null}

      <div className="grid gap-3 lg:grid-cols-[1fr_20rem]">
        <div>
          <AddElementBar allowed={allowed ?? []} disabled={!editable} onAdd={(id) => canvas.current?.add(id)} />
        <Suspense fallback={<p className="text-sm text-aura-muted" aria-busy>{t('modules.loading')}</p>}>
          <DiagramCanvas
            ref={canvas}
            xml={xml}
            issues={issues}
            allowed={allowed ?? []}
            readOnly={!editable}
            onXml={(next) => {
              if (next === latest.current) return
              latest.current = next
              setDirty(true)
              setProblem(null)
            }}
            onSelect={setSelection}
            onReady={(error) => setCanvasError(error ?? null)}
          />
        </Suspense>
        </div>
        <div className="flex flex-col gap-3">
          {issues ? <ProblemsPanel issues={issues} validating={false} failed={false} onSelect={(id) => canvas.current?.select(id)} /> : null}
          <PropertiesPanel view={selection} readOnly={!editable} listBase={listBase.replace(/\/modules$/, '')} mode="module" onPatch={(id, patch) => canvas.current?.update(id, patch)} />
        </div>
      </div>
    </div>
  )
}
