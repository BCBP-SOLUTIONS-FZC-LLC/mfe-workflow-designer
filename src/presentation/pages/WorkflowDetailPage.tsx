// D2, the workflow detail (LLD §7.2, spec D2): header with "Start a draft" or "Edit draft", the needs-attention banner, and
// the Overview, Versions, Nodes and Diff tabs. Nothing here is computed from the fixture catalogue: every number and row
// comes from the Definition Service, and "View runs" replaces a running-instance count the service does not give.
import { useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router-dom'
import { useRouteTemplate, useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { formatDate } from '@bcbp-solutions-fzc-llc/frontend-sdk/i18n'
import { workflowBase } from '../../application/queries/paths'
import { defaultVersionId, exportFileName, planned } from '../../application/queries/versions'
import type { BpmnIssue, VersionSummary } from '../../domain/entities/definition'
import type { WorkflowProblem } from '../../domain/entities/problem'
import { canCopyVersion, canPromote, derivedStatus, needsAttention } from '../../domain/rules/definition'
import { APP_ID } from '../../shared/constants/app'
import { downloadText } from '../../shared/download'
import { AccentButton, Badge, PageHeader, PrimaryButton, SecondaryButton, SelectInput } from '../components/ui'
import { failureText } from '../features/detail/failure'
import {
  useArchive,
  useDiff,
  useExport,
  useLevelLabels,
  useNodes,
  usePeople,
  usePromote,
  useRecheck,
  useRuns,
  useStartDraft,
  useVersion,
  useVersionList,
  useWorkflow,
} from '../features/detail/queries'
import { CloneDialog, ConfirmDialog, IssuesDialog, StarterDialog, ViewDialog } from '../features/detail/VersionDialogs'
import type { DetailContext } from '../state/detailContext'
import { useDependencies } from '../state/dependencies'
import type { AppShellOutletContext } from '../state/outletContext'

const DAY: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' }
const day = (iso: string | undefined) => (iso ? formatDate(iso, DAY) || iso : '')
const NO_PROBLEM: WorkflowProblem = { status: 0, code: '', message: '', fields: [], extras: {} }

export default function WorkflowDetailLayout() {
  useRouteTemplate('/t/:slug/workflows/:workflowId')
  const t = useT(APP_ID)
  const { workflowId = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const shell = useOutletContext<AppShellOutletContext>()
  const { readProblem, telemetry } = useDependencies()
  const workflow = useWorkflow(workflowId)
  const startDraft = useStartDraft(workflowId)
  // A page that sent the user here (the editor, after a publish) can leave a message in the navigation state.
  const [message, setMessage] = useState<string | null>(() => (location.state as { notice?: string } | null)?.notice ?? null)
  const listBase = workflowBase(location.pathname)
  const base = `${listBase}/${workflowId}`

  if (workflow.isError) {
    const problem = readProblem(workflow.error)
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p className="m-0">{problem?.status === 404 ? t('detail.missing') : t('detail.loadFailed')}</p>
        <div className="mt-2 flex gap-2">
          {problem?.status === 404 ? null : <SecondaryButton onClick={() => void workflow.refetch()}>{t('detail.retry')}</SecondaryButton>}
          <Link to={listBase} className="rounded-lg border border-aura-border bg-aura-surface px-3 py-2 text-sm font-medium text-aura-text no-underline hover:bg-aura-hover">{t('detail.backToList')}</Link>
        </div>
      </div>
    )
  }
  if (!workflow.data) return <p className="text-sm text-aura-muted" aria-busy>{t('detail.loading')}</p>

  const data = workflow.data
  const status = derivedStatus(data)
  const active = data.versions.find((v) => v.id === data.activeVersionId)
  const context: DetailContext = { ...shell, workflow: data, workflowId, listBase, base, report: setMessage }

  const draftAction = () => {
    if (data.hasDraft) return navigate(`${base}/edit`)
    startDraft.mutate(undefined, {
      onSuccess: () => {
        telemetry.done('start_draft')
        navigate(`${base}/edit`)
      },
      onError: (error) => {
        telemetry.failed('start_draft', error)
        const problem = readProblem(error) ?? NO_PROBLEM
        // A draft already exists (someone started one): open it. Anything else is said and nothing changes.
        if (problem.code === 'DRAFT_ALREADY_EXISTS') navigate(`${base}/edit`)
        else setMessage(failureText(problem, t))
      },
    })
  }

  const tabs = [
    { to: base, label: t('detail.tab.overview'), end: true },
    { to: `${base}/versions`, label: t('detail.tab.versions'), end: false },
    { to: `${base}/nodes`, label: t('detail.tab.nodes'), end: false },
    { to: `${base}/diff`, label: t('detail.tab.diff'), end: false },
  ]

  return (
    <div>
      <PageHeader
        title={data.name}
        section={data.key}
        subtitle={data.description}
        actions={
          <>
            {status.kind === 'published' ? <Badge tone="green">{t('detail.chip.published', { version: status.versionNumber })}</Badge> : status.kind === 'draft' ? <Badge tone="amber">{t('detail.chip.draft')}</Badge> : <Badge tone="neutral">{t('detail.chip.archived')}</Badge>}
            {needsAttention(active) ? <Badge tone="red">{t('detail.chip.attention')}</Badge> : null}
            {!shell.readOnly && (data.hasDraft || data.activeVersionId) ? (
              <PrimaryButton disabled={startDraft.isPending} onClick={draftAction}>
                {data.hasDraft ? t('detail.editDraft') : t('detail.startDraft')}
              </PrimaryButton>
            ) : null}
          </>
        }
      />
      {needsAttention(active) ? <AttentionBanner workflowId={workflowId} versionId={active!.id} base={base} /> : null}
      <p role="status" aria-live="polite" className={message ? 'mb-3 rounded-lg border border-aura-border bg-aura-surface px-3 py-2 text-sm' : 'sr-only'}>
        {message}
      </p>
      <nav className="mb-4 flex flex-wrap gap-2" aria-label={t('detail.nav')}>
        {tabs.map((tab) => (
          <NavLink key={tab.to} to={tab.to} end={tab.end} className={({ isActive }) => `whitespace-nowrap rounded-full px-2.5 py-1.5 text-[0.8rem] font-medium no-underline ${isActive ? 'bg-aura-primary-soft text-aura-on-soft' : 'text-aura-muted hover:bg-aura-hover hover:text-aura-text'}`}>
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Outlet context={context} />
    </div>
  )
}

/** The active version's people changed (a default person left the department): which steps, and the two ways out. */
function AttentionBanner({ workflowId, versionId, base }: { workflowId: string; versionId: string; base: string }) {
  const t = useT(APP_ID)
  const version = useVersion(workflowId, versionId)
  const nodes = useNodes(workflowId, versionId)
  const names = new Map((nodes.data?.nodes ?? []).map((n) => [n.nodeId, n.name ?? n.nodeId]))
  return (
    <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
      <p className="m-0 font-medium">{t('detail.attention.title')}</p>
      <p className="mb-0 mt-1">{t('detail.attention.body')}</p>
      {version.data && version.data.validationErrors.length > 0 ? (
        <ul className="mb-0 mt-2 list-disc pl-5">
          {version.data.validationErrors.map((error) => (
            <li key={`${error.nodeId}-${error.error}`}>{`${names.get(error.nodeId) ?? error.nodeId}: ${error.error}`}</li>
          ))}
        </ul>
      ) : null}
      <p className="mb-0 mt-2 flex flex-wrap gap-x-4 gap-y-1">
        <Link to={`${base}/edit`} className="text-aura-danger underline">{t('detail.attention.fix')}</Link>
        <Link to={`${base}/versions`} className="text-aura-danger underline">{t('detail.attention.promote')}</Link>
      </p>
    </div>
  )
}

export function OverviewTab() {
  useRouteTemplate('/t/:slug/workflows/:workflowId')
  const t = useT(APP_ID)
  const { workflow, workflowId, readOnly, report } = useOutletContext<DetailContext>()
  const { readProblem, telemetry } = useDependencies()
  const archive = useArchive(workflowId)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showRuns, setShowRuns] = useState(false)
  const active = workflow.versions.find((v) => v.id === workflow.activeVersionId)
  const people = usePeople(active ? [active.createdByUserId] : [])
  const runs = useRuns(workflow.activeVersionId, showRuns)

  const doArchive = () =>
    archive.mutate(undefined, {
      onSuccess: () => {
        telemetry.done('archive')
        setConfirming(false)
        setError(null)
        report(t('detail.archived'))
      },
      onError: (e) => {
        telemetry.failed('archive', e)
        const problem = readProblem(e)
        // A 503 means the service could not check for running workflows, so nothing was archived.
        setError(!problem || problem.status === 503 ? t('detail.archive.unavailable') : failureText(problem, t))
      },
    })

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="rounded-[18px] border border-white/70 bg-aura-surface shadow-dash p-4">
        <h2 className="mb-2 mt-0 text-sm font-semibold">{t('detail.overview.active')}</h2>
        {active ? (
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-aura-muted">{t('detail.col.version')}</dt>
            <dd className="m-0">{`v${active.versionNumber ?? ''}`}</dd>
            <dt className="text-aura-muted">{t('detail.col.published')}</dt>
            <dd className="m-0">{day(active.publishedAt)}</dd>
            <dt className="text-aura-muted">{t('detail.col.createdBy')}</dt>
            <dd className="m-0">{people.data?.get(active.createdByUserId) ?? t('detail.unknownUser')}</dd>
          </dl>
        ) : (
          <p className="m-0 text-sm text-aura-muted">{t('detail.overview.noActive')}</p>
        )}
        <p className="mb-0 mt-3 text-xs text-aura-muted">{t('detail.overview.keepNote')}</p>
      </section>
      <section className="rounded-[18px] border border-white/70 bg-aura-surface shadow-dash p-4">
        <h2 className="mb-2 mt-0 text-sm font-semibold">{t('detail.overview.runs')}</h2>
        {workflow.activeVersionId ? (
          <>
            <SecondaryButton onClick={() => setShowRuns((v) => !v)}>{showRuns ? t('detail.runs.hide') : t('detail.runs.view')}</SecondaryButton>
            {showRuns ? (
              <div className="mt-3 text-sm" aria-busy={runs.isFetching}>
                {runs.isError ? <p role="alert" className="m-0 text-aura-danger">{t('detail.runs.failed')}</p> : null}
                {runs.data && runs.data.pages.every((p) => p.items.length === 0) ? <p className="m-0 text-aura-muted">{t('detail.runs.none')}</p> : null}
                <ul className="m-0 list-none p-0">
                  {runs.data?.pages.flatMap((p) => p.items).map((run) => (
                    <li key={run.id} className="border-t border-aura-border py-1.5">{`${run.businessKey} · ${run.status} · ${day(run.startedAt)}`}</li>
                  ))}
                </ul>
                {runs.hasNextPage ? <div className="mt-2"><SecondaryButton disabled={runs.isFetchingNextPage} onClick={() => void runs.fetchNextPage()}>{t('detail.runs.more')}</SecondaryButton></div> : null}
              </div>
            ) : null}
          </>
        ) : (
          <p className="m-0 text-sm text-aura-muted">{t('detail.runs.noActive')}</p>
        )}
      </section>
      {!readOnly && workflow.activeVersionId ? (
        <section className="rounded-[18px] border border-white/70 bg-aura-surface shadow-dash p-4 md:col-span-2">
          <h2 className="mb-2 mt-0 text-sm font-semibold">{t('detail.overview.archive')}</h2>
          <SecondaryButton onClick={() => { setError(null); setConfirming(true) }}>{t('detail.archive')}</SecondaryButton>
        </section>
      ) : null}
      {confirming ? <ConfirmDialog title={t('detail.archive')} body={t('detail.archive.body')} confirm={t('detail.archive')} busy={archive.isPending} error={error} onConfirm={doArchive} onClose={() => setConfirming(false)} /> : null}
    </div>
  )
}

export function VersionsTab() {
  useRouteTemplate('/t/:slug/workflows/:workflowId')
  const t = useT(APP_ID)
  const navigate = useNavigate()
  const { workflow, workflowId, base, listBase, readOnly, report } = useOutletContext<DetailContext>()
  const { readProblem, telemetry } = useDependencies()
  const [params, setParams] = useSearchParams()
  const page = Math.max(1, Number(params.get('page')) || 1)
  const list = useVersionList(workflowId, page)
  const people = usePeople((list.data?.items ?? []).map((v) => v.createdByUserId))
  const promote = usePromote(workflowId)
  const exporter = useExport(workflowId)
  const recheck = useRecheck(workflowId)
  const [viewing, setViewing] = useState<VersionSummary | null>(null)
  const [promoting, setPromoting] = useState<VersionSummary | null>(null)
  const [cloning, setCloning] = useState<VersionSummary | null>(null)
  const [saving, setSaving] = useState<VersionSummary | null>(null)
  const [issues, setIssues] = useState<{ version: VersionSummary; issues: BpmnIssue[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const label = (v: VersionSummary) => (v.versionNumber !== undefined ? t('detail.versionLabel', { version: v.versionNumber }) : t('detail.draftLabel'))
  const total = list.data?.pagination.totalCount ?? 0
  const pages = Math.max(1, Math.ceil(total / (list.data?.pagination.limit ?? 20)))

  const doExport = (v: VersionSummary) =>
    exporter.mutate(v.id, {
      onSuccess: (xml) => {
        const file = exportFileName(workflow.key, v)
        downloadText(file, xml)
        telemetry.done('export')
        report(t('detail.exported', { file }))
      },
      onError: (e) => {
        telemetry.failed('export', e)
        report(failureText(readProblem(e), t))
      },
    })
  const doRecheck = (v: VersionSummary) =>
    recheck.mutate(v.id, {
      onSuccess: (r) => {
        telemetry.done('validate')
        setIssues({ version: v, issues: r.issues })
      },
      onError: (e) => {
        telemetry.failed('validate', e)
        report(failureText(readProblem(e), t))
      },
    })
  const doPromote = () =>
    promoting &&
    promote.mutate(promoting.id, {
      onSuccess: () => {
        telemetry.done('promote')
        report(t('detail.promoted', { version: promoting.versionNumber ?? 0 }))
        setPromoting(null)
        setError(null)
      },
      onError: (e) => {
        telemetry.failed('promote', e)
        setError(failureText(readProblem(e), t))
      },
    })
  const compare = (v: VersionSummary) => {
    const other = workflow.activeVersionId && workflow.activeVersionId !== v.id ? workflow.activeVersionId : (workflow.versions.find((x) => x.status === 'DRAFT' && x.id !== v.id)?.id ?? '')
    navigate(`${base}/diff?base=${v.id}${other ? `&target=${other}` : ''}`)
  }

  return (
    <div>
      {list.isError ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="m-0">{t('detail.versions.failed')}</p>
          <div className="mt-2"><SecondaryButton onClick={() => void list.refetch()}>{t('detail.retry')}</SecondaryButton></div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[18px] border border-white/70 bg-aura-surface shadow-dash" aria-busy={list.isFetching}>
          <table className="w-full min-w-[860px] border-collapse text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-aura-muted">
              <tr>
                {(['detail.col.version', 'detail.col.status', 'detail.col.valid', 'detail.col.createdBy', 'detail.col.created', 'detail.col.published', 'detail.col.actions'] as const).map((h) => (
                  <th key={h} className="px-3 py-3 font-semibold">{t(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.isPending ? (
                <tr><td colSpan={7} className="px-3 py-8 text-center text-aura-muted">{t('detail.loading')}</td></tr>
              ) : (
                list.data.items.map((v) => (
                  <tr key={v.id} className="border-t border-aura-border hover:bg-aura-hover">
                    <td className="px-3 py-3 font-medium">{label(v)}{v.id === workflow.activeVersionId ? <span className="ml-2 text-xs text-aura-muted">{t('detail.activeMark')}</span> : null}</td>
                    <td className="px-3 py-3"><Badge tone={v.status === 'PUBLISHED' ? 'green' : v.status === 'DRAFT' ? 'amber' : 'neutral'}>{v.status === 'PUBLISHED' ? t('detail.status.published') : v.status === 'DRAFT' ? t('detail.status.draft') : t('detail.status.archived')}</Badge></td>
                    <td className="px-3 py-3">{v.isValid ? t('detail.valid.yes') : <Badge tone="red">{t('detail.chip.attention')}</Badge>}</td>
                    <td className="px-3 py-3">{people.data?.get(v.createdByUserId) ?? t('detail.unknownUser')}</td>
                    <td className="px-3 py-3">{day(v.createdAt)}</td>
                    <td className="px-3 py-3">{day(v.publishedAt)}</td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <SecondaryButton ariaLabel={t('detail.act.viewNamed', { name: label(v) })} onClick={() => setViewing(v)}>{t('detail.act.view')}</SecondaryButton>
                        <AccentButton ariaLabel={t('detail.act.exportNamed', { name: label(v) })} disabled={exporter.isPending} onClick={() => doExport(v)}>{t('detail.act.export')}</AccentButton>
                        <SecondaryButton ariaLabel={t('detail.act.compareNamed', { name: label(v) })} onClick={() => compare(v)}>{t('detail.act.compare')}</SecondaryButton>
                        {v.status !== 'DRAFT' ? <SecondaryButton ariaLabel={t('detail.act.recheckNamed', { name: label(v) })} disabled={recheck.isPending} onClick={() => doRecheck(v)}>{t('detail.act.recheck')}</SecondaryButton> : null}
                        {!readOnly && canPromote(v) && v.id !== workflow.activeVersionId ? <SecondaryButton ariaLabel={t('detail.act.promoteNamed', { name: label(v) })} onClick={() => { setError(null); setPromoting(v) }}>{t('detail.act.promote')}</SecondaryButton> : null}
                        {!readOnly && canCopyVersion(v) ? <SecondaryButton ariaLabel={t('detail.act.cloneNamed', { name: label(v) })} onClick={() => setCloning(v)}>{t('detail.act.clone')}</SecondaryButton> : null}
                        {!readOnly && canCopyVersion(v) ? <SecondaryButton ariaLabel={t('detail.act.starterNamed', { name: label(v) })} onClick={() => setSaving(v)}>{t('detail.act.starter')}</SecondaryButton> : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
      {list.data ? (
        <div className="mt-3 flex items-center justify-end gap-2 text-sm text-aura-muted">
          <SecondaryButton disabled={page <= 1} onClick={() => setParams(page - 1 > 1 ? { page: String(page - 1) } : {}, { replace: true })}>{t('detail.prev')}</SecondaryButton>
          <span>{t('detail.page', { page, pages })}</span>
          <SecondaryButton disabled={page >= pages} onClick={() => setParams({ page: String(page + 1) }, { replace: true })}>{t('detail.next')}</SecondaryButton>
        </div>
      ) : null}

      {viewing ? <ViewDialog workflowId={workflowId} versionId={viewing.id} title={t('detail.view.title', { name: label(viewing) })} onClose={() => setViewing(null)} /> : null}
      {promoting ? <ConfirmDialog title={t('detail.promote.title', { name: label(promoting) })} body={t('detail.promote.body')} confirm={t('detail.act.promote')} busy={promote.isPending} error={error} onConfirm={doPromote} onClose={() => setPromoting(null)} /> : null}
      {cloning ? <CloneDialog workflowId={workflowId} versionId={cloning.id} sourceName={workflow.name} onClose={() => setCloning(null)} onCloned={(id) => navigate(`${listBase}/${id}`)} /> : null}
      {saving ? <StarterDialog versionId={saving.id} defaultName={workflow.name} onClose={() => setSaving(null)} onSaved={(name) => { setSaving(null); report(t('detail.starter.saved', { name })) }} /> : null}
      {issues ? <IssuesDialog title={t('detail.recheck.title', { name: label(issues.version) })} issues={issues.issues} onClose={() => setIssues(null)} /> : null}
    </div>
  )
}

export function NodesTab() {
  useRouteTemplate('/t/:slug/workflows/:workflowId')
  const t = useT(APP_ID)
  const { workflow, workflowId } = useOutletContext<DetailContext>()
  const [params, setParams] = useSearchParams()
  const list = useVersionList(workflowId, 1)
  const versions = planned(list.data?.items ?? workflow.versions)
  const chosen = params.get('version') ?? defaultVersionId(versions, workflow.activeVersionId)
  const nodes = useNodes(workflowId, chosen)
  const people = usePeople((nodes.data?.nodes ?? []).flatMap((n) => n.defaultUserIds))
  const levels = useLevelLabels()

  if (versions.length === 0) return <p className="text-sm text-aura-muted">{t('detail.nodes.none')}</p>
  return (
    <div>
      <div className="mb-3 max-w-xs">
        <SelectInput
          label={t('detail.nodes.version')}
          value={chosen ?? ''}
          onChange={(v) => setParams({ version: v }, { replace: true })}
          options={versions.map((v) => ({ value: v.id, label: t('detail.versionLabel', { version: v.versionNumber ?? 0 }) }))}
        />
      </div>
      {nodes.isError ? <p role="alert" className="text-sm text-aura-danger">{t('detail.nodes.failed')}</p> : null}
      <div className="overflow-x-auto rounded-[18px] border border-white/70 bg-aura-surface shadow-dash">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-aura-muted">
            <tr>
              {(['detail.nodes.step', 'detail.nodes.stage', 'detail.nodes.department', 'detail.nodes.level', 'detail.nodes.people'] as const).map((h) => (
                <th key={h} className="px-3 py-3 font-semibold">{t(h)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(nodes.data?.nodes ?? []).map((n) => (
              <tr key={n.nodeKey} className="border-t border-aura-border hover:bg-aura-hover">
                <td className="px-3 py-3 font-medium">{n.name ?? n.nodeId}</td>
                <td className="px-3 py-3">{n.stageType}</td>
                <td className="px-3 py-3">{n.department.label}</td>
                <td className="px-3 py-3">{levels.data?.get(n.roleLevel) ?? n.roleLevel}</td>
                <td className="px-3 py-3">{n.defaultUserIds.length === 0 ? t('detail.nodes.nobody') : n.defaultUserIds.map((id) => people.data?.get(id) ?? t('detail.unknownUser')).join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {nodes.data && nodes.data.waits.length > 0 ? (
        <div className="mt-4">
          <h2 className="mb-1 text-sm font-semibold">{t('detail.nodes.waits')}</h2>
          <ul className="m-0 list-disc pl-5 text-sm">
            {nodes.data.waits.map((w) => (
              <li key={w.key}>{t('detail.nodes.waitsFor', { message: w.message })}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

export function DiffTab() {
  useRouteTemplate('/t/:slug/workflows/:workflowId')
  const t = useT(APP_ID)
  const { workflow, workflowId } = useOutletContext<DetailContext>()
  const [params, setParams] = useSearchParams()
  const list = useVersionList(workflowId, 1)
  const versions = list.data?.items ?? workflow.versions
  const base = params.get('base') ?? workflow.activeVersionId ?? versions[0]?.id
  const target = params.get('target') ?? versions.find((v) => v.id !== base)?.id
  const diff = useDiff(workflowId, base, target)
  const label = (v: VersionSummary) => (v.versionNumber !== undefined ? t('detail.versionLabel', { version: v.versionNumber }) : t('detail.draftLabel'))
  const options = versions.map((v) => ({ value: v.id, label: label(v) }))
  const set = (key: 'base' | 'target', value: string) => setParams({ base: base ?? '', target: target ?? '', [key]: value }, { replace: true })

  if (versions.length < 2) return <p className="text-sm text-aura-muted">{t('detail.diff.needTwo')}</p>
  return (
    <div>
      <div className="mb-3 grid max-w-xl gap-3 md:grid-cols-2">
        <SelectInput label={t('detail.diff.base')} value={base ?? ''} onChange={(v) => set('base', v)} options={options} />
        <SelectInput label={t('detail.diff.target')} value={target ?? ''} onChange={(v) => set('target', v)} options={options} />
      </div>
      {base === target ? <p className="text-sm text-aura-muted">{t('detail.diff.same')}</p> : null}
      {diff.isError ? <p role="alert" className="text-sm text-aura-danger">{t('detail.diff.failed')}</p> : null}
      {diff.data ? (
        <div className="rounded-[18px] border border-white/70 bg-aura-surface shadow-dash p-4 text-sm">
          <p className="mt-0"><Badge tone={diff.data.changeType === 'STRUCTURAL' ? 'amber' : 'blue'}>{diff.data.changeType === 'STRUCTURAL' ? t('detail.diff.structural') : t('detail.diff.metadataOnly')}</Badge></p>
          <DiffList title={t('detail.diff.added')} items={diff.data.addedDepartments} />
          <DiffList title={t('detail.diff.removed')} items={diff.data.removedDepartments} />
          <DiffList title={t('detail.diff.stages')} items={diff.data.stageChanges.map((c) => c.nodeKey ?? '')} />
          <DiffList title={t('detail.diff.metadata')} items={diff.data.metadataChanges.map((c) => c.nodeKey ?? '')} />
          {diff.data.stepChanges.length > 0 ? (
            <div className="mt-3">
              <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-aura-muted">{t('detail.diff.steps')}</h2>
              {diff.data.stepChanges.map((c, i) => (
                <details key={i} className="mb-1">
                  <summary className="cursor-pointer">{t('detail.diff.step', { count: i + 1 })}</summary>
                  <pre className="overflow-x-auto rounded bg-aura-hover p-2 text-xs">{JSON.stringify(c, null, 2)}</pre>
                </details>
              ))}
            </div>
          ) : null}
          {diff.data.addedDepartments.length + diff.data.removedDepartments.length + diff.data.stageChanges.length + diff.data.metadataChanges.length + diff.data.stepChanges.length === 0 ? <p className="mb-0">{t('detail.diff.none')}</p> : null}
        </div>
      ) : null}
    </div>
  )
}

function DiffList({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <div className="mt-3">
      <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-aura-muted">{title}</h2>
      <ul className="m-0 list-disc pl-5">
        {items.map((item, i) => (
          <li key={`${item}-${i}`}>{item}</li>
        ))}
      </ul>
    </div>
  )
}

/** The Usage tab is gone (the service gives no running-instance count); its address redirects to the overview for one release. */
export function UsageRedirect() {
  return <Navigate to=".." relative="path" replace />
}
