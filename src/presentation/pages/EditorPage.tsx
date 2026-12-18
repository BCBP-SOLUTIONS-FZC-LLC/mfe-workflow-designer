// D3, the editor (LLD §7.3 to §7.6, spec D3): the draft on a modeler limited to the service's allow-list, live validation in a
// problems panel and as badges, autosave with the draft's lock token, and publish and discard. This page is the composition:
// the engine is `useDraftEditor`, the canvas is a lazy chunk, and nothing here keeps a catalogue or a secret.
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { useRouteTemplate, useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { workflowBase } from '../../application/queries/paths'
import { exportFileName } from '../../application/queries/versions'
import { APP_ID } from '../../shared/constants/app'
import { PrimaryButton, SecondaryButton, TextInput } from '../components/ui'
import { failureText } from '../features/detail/failure'
import { useStartDraft, useWorkflow } from '../features/detail/queries'
import type { ElementView } from '../../domain/entities/element'
import type { CanvasHandle } from '../features/editor/DiagramCanvas'
import { ConflictDialog, DiscardDialog, DivergenceDialog } from '../features/editor/EditorDialogs'
import AddElementBar from '../features/editor/AddElementBar'
import ProblemsPanel from '../features/editor/ProblemsPanel'
import PropertiesPanel from '../features/editor/PropertiesPanel'
import { useAllowedElements, useDraft, useLossyContent } from '../features/editor/queries'
import { useDraftEditor, type SaveState } from '../features/editor/useDraftEditor'
import { useDependencies } from '../state/dependencies'
import type { AppShellOutletContext } from '../state/outletContext'

// The modeler is its own chunk (LLD §12.1): the list and the detail never load it.
const DiagramCanvas = lazy(() => import('../features/editor/DiagramCanvas'))

export default function EditorPage() {
  useRouteTemplate('/t/:slug/workflows/:workflowId/edit')
  const t = useT(APP_ID)
  const { workflowId = '' } = useParams()
  const location = useLocation()
  const listBase = workflowBase(location.pathname)
  const base = `${listBase}/${workflowId}`
  const { readProblem } = useDependencies()
  const [reload, setReload] = useState(0)
  const workflow = useWorkflow(workflowId)
  const draft = useDraft(workflowId, reload)
  const allowed = useAllowedElements()
  const lossy = useLossyContent(draft.data?.bpmnXml)

  if (draft.isError) {
    const problem = readProblem(draft.error)
    return problem?.code === 'DRAFT_NOT_FOUND' || problem?.status === 404 ? <NoDraft workflowId={workflowId} base={base} onStarted={() => setReload((n) => n + 1)} activeNumber={workflow.data?.activeVersionNumber} /> : (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p className="m-0">{t('editor.loadFailed')}</p>
        <div className="mt-2 flex gap-2">
          <SecondaryButton onClick={() => void draft.refetch()}>{t('editor.retry')}</SecondaryButton>
          <Link to={base} className="rounded-lg border border-aura-border bg-aura-surface px-3 py-2 text-sm font-medium text-aura-text no-underline hover:bg-aura-hover">{t('editor.back')}</Link>
        </div>
      </div>
    )
  }
  if (!draft.data || !workflow.data || lossy.data === undefined) return <p className="text-sm text-aura-muted" aria-busy>{t('editor.loading')}</p>

  return (
    <Workspace
      key={`${workflowId}-${reload}`}
      workflowId={workflowId}
      base={base}
      listBase={listBase}
      draft={draft.data}
      name={workflow.data.name}
      description={workflow.data.description}
      workflowKey={workflow.data.key}
      activeVersionId={workflow.data.activeVersionId}
      lossy={lossy.data}
      allowed={allowed.data}
      allowedFailed={allowed.isError}
      retryAllowed={() => void allowed.refetch()}
      onReload={() => setReload((n) => n + 1)}
    />
  )
}

function NoDraft({ workflowId, base, activeNumber, onStarted }: { workflowId: string; base: string; activeNumber: number | undefined; onStarted: () => void }) {
  const t = useT(APP_ID)
  const { readProblem } = useDependencies()
  const { readOnly } = useOutletContext<AppShellOutletContext>()
  const start = useStartDraft(workflowId)
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="rounded-[18px] border border-white/70 bg-aura-surface shadow-dash p-4 text-sm">
      <p className="mt-0">{t('editor.noDraft')}</p>
      {error ? <p role="alert" className="text-aura-danger">{error}</p> : null}
      <div className="flex gap-2">
        {!readOnly && activeNumber !== undefined ? (
          <PrimaryButton disabled={start.isPending} onClick={() => start.mutate(undefined, { onSuccess: onStarted, onError: (e) => setError(failureText(readProblem(e), t)) })}>
            {t('editor.startFrom', { version: activeNumber })}
          </PrimaryButton>
        ) : null}
        <Link to={base} className="rounded-lg border border-aura-border bg-aura-surface px-3 py-2 text-sm font-medium text-aura-text no-underline hover:bg-aura-hover">{t('editor.back')}</Link>
      </div>
    </div>
  )
}

type WorkspaceProps = {
  workflowId: string
  base: string
  listBase: string
  draft: NonNullable<ReturnType<typeof useDraft>['data']>
  name: string
  description: string
  workflowKey: string
  activeVersionId: string | undefined
  lossy: string[]
  allowed: string[] | undefined
  allowedFailed: boolean
  retryAllowed: () => void
  onReload: () => void
}

function Workspace(props: WorkspaceProps) {
  const t = useT(APP_ID)
  const navigate = useNavigate()
  const { readOnly } = useOutletContext<AppShellOutletContext>()
  const canvas = useRef<CanvasHandle>(null)
  const [selection, setSelection] = useState<ElementView | null>(null)
  const [canvasError, setCanvasError] = useState<string | null>(null)
  const [name, setName] = useState(props.name)
  const [description, setDescription] = useState(props.description)
  const [discarding, setDiscarding] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const [fullscreen, setFullscreen] = useState(false)
  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === stage.current)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  const label = fullscreen ? t('editor.fullscreen.exit') : t('editor.fullscreen.enter')
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void stage.current?.requestFullscreen?.()
  }
  const blocked = props.lossy.length > 0 || canvasError !== null
  const editable = !readOnly && !blocked && !props.allowedFailed && props.allowed !== undefined

  const done = (notice: string) => navigate(props.base, { state: { notice } })
  const editor = useDraftEditor({
    workflowId: props.workflowId,
    draft: props.draft,
    name: props.name,
    description: props.description,
    activeVersionId: props.activeVersionId,
    blocked,
    fileName: exportFileName(props.workflowKey, { status: 'DRAFT' }),
    handlers: {
      onPublished: (result) => done(t('editor.published', { version: result.versionNumber })),
      onDiscarded: () => done(t('editor.discarded')),
      onVersionTaken: () => done(t('editor.alreadyPublished')),
      onReload: props.onReload,
    },
  })

  const status: Record<SaveState, string> = {
    saved: t('editor.save.saved'),
    dirty: t('editor.save.dirty'),
    saving: t('editor.save.saving'),
    failed: t('editor.save.failed'),
    conflict: t('editor.save.conflict'),
    invalid: t('editor.save.invalid'),
    blocked: t('editor.save.blocked'),
  }
  const saveState: SaveState = blocked ? 'blocked' : editor.saveState

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-[16rem] flex-1">
          <Link to={props.base} className="mb-2 inline-block text-sm text-aura-ink no-underline">{t('editor.back')}</Link>
          <h1 className="mb-2 mt-0 text-xl font-semibold">{t('editor.title', { name: props.name })}</h1>
          <div className="grid gap-2 md:grid-cols-2">
            <TextInput label={t('editor.name')} value={name} onChange={(v) => { setName(v); editor.setMeta({ name: v }) }} />
            <TextInput label={t('editor.description')} value={description} onChange={(v) => { setDescription(v); editor.setMeta({ description: v }) }} />
          </div>
          <p className="mb-0 mt-1 text-xs text-aura-muted">{t('editor.metaNote')}</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <p role="status" aria-live="polite" className="m-0 text-sm text-aura-muted">{status[saveState]}</p>
          {saveState === 'failed' || saveState === 'invalid' ? (
            <SecondaryButton onClick={editor.retry}>{t('editor.save.retry')}</SecondaryButton>
          ) : null}
          {!readOnly ? (
            <div className="flex gap-2">
              <SecondaryButton onClick={() => setDiscarding(true)}>{t('editor.discard')}</SecondaryButton>
              <PrimaryButton disabled={!editor.canPublish || editor.publishing || !editable} onClick={() => void editor.publish()}>{t('editor.publish')}</PrimaryButton>
            </div>
          ) : null}
        </div>
      </div>

      {props.lossy.length > 0 ? (
        <div role="alert" className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="m-0 font-medium">{t('editor.lossy.title')}</p>
          <p className="mb-0 mt-1">{t('editor.lossy.body')}</p>
          <ul className="mb-0 mt-1 list-disc pl-5 text-xs">{props.lossy.map((w, i) => <li key={`${w}-${i}`}>{w}</li>)}</ul>
        </div>
      ) : null}
      {canvasError ? <p role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{t('editor.canvasFailed')}</p> : null}
      {props.allowedFailed ? (
        <div role="alert" className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="m-0">{t('editor.allowedFailed')}</p>
          <div className="mt-2"><SecondaryButton onClick={props.retryAllowed}>{t('editor.retry')}</SecondaryButton></div>
        </div>
      ) : null}
      {editor.publishError ? <PublishError code={editor.publishError.code} status={editor.publishError.status} /> : null}

      <div ref={stage} className={`grid gap-3 lg:grid-cols-[1fr_20rem] ${fullscreen ? 'h-full grid-rows-[minmax(0,1fr)] bg-aura-surface p-3' : ''}`}>
        <div className={fullscreen ? 'flex min-h-0 flex-col gap-2' : ''}>
          {props.allowed === undefined && !props.allowedFailed ? (
            <p className="text-sm text-aura-muted" aria-busy>{t('editor.loading')}</p>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2">
                <AddElementBar allowed={props.allowed ?? []} disabled={!editable} onAdd={(id) => canvas.current?.add(id)} />
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  title={label}
                  aria-label={label}
                  className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-aura-border bg-aura-surface text-aura-text hover:bg-aura-hover"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    {fullscreen ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
                  </svg>
                </button>
              </div>
            <Suspense fallback={<p className="text-sm text-aura-muted" aria-busy>{t('editor.loading')}</p>}>
              <DiagramCanvas
                ref={canvas}
                xml={props.draft.bpmnXml}
                issues={editor.issues}
                allowed={props.allowed ?? []}
                readOnly={!editable}
                fill={fullscreen}
                onXml={editor.onXml}
                onSelect={setSelection}
                onReady={(error) => setCanvasError(error ?? null)}
              />
            </Suspense>
            </>
          )}
          <p className={`mb-0 mt-2 text-xs text-aura-muted ${fullscreen ? 'hidden' : ''}`}>
            {t('editor.textAlternative')} <Link to={`${props.base}/nodes`} className="text-aura-ink underline">{t('editor.textAlternativeLink')}</Link>
          </p>
        </div>
        <div className={`flex flex-col gap-3 ${fullscreen ? 'min-h-0 overflow-auto' : ''}`}>
          <ProblemsPanel issues={editor.issues} validating={editor.validating} failed={editor.validateFailed} onSelect={(id) => canvas.current?.select(id)} />
          <PropertiesPanel view={selection} readOnly={!editable} listBase={props.listBase} onPatch={(id, patch) => canvas.current?.update(id, patch)} />
        </div>
      </div>

      {editor.conflict ? <ConflictDialog onReload={editor.reloadTheirs} onDownload={editor.downloadMine} /> : null}
      {editor.divergence ? <DivergenceDialog diff={editor.divergence.diff} busy={editor.publishing} onConfirm={() => void editor.confirmDivergence()} onCancel={editor.cancelDivergence} /> : null}
      {discarding ? <DiscardDialog onConfirm={() => void editor.discard()} onCancel={() => setDiscarding(false)} /> : null}
    </div>
  )
}

function PublishError({ code, status }: { code: string; status: number }) {
  const t = useT(APP_ID)
  const text =
    code === 'NOT_SAVED'
      ? t('editor.publishErr.notSaved')
      : code === 'BPMN_VALIDATION_FAILED' || code === 'ASSIGNEE_INELIGIBLE'
        ? code === 'ASSIGNEE_INELIGIBLE'
          ? t('editor.publishErr.ineligible')
          : t('editor.publishErr.validation')
        : status === 0 || status === 503
          ? t('editor.publishErr.unavailable')
          : t('editor.publishErr.generic', { code: code || String(status) })
  return <p role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{text}</p>
}
