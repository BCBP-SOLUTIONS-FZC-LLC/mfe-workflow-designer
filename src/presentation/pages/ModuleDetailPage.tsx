// D4, one module (LLD §7.7, spec D4): its description and process id, its versions with publish, the contract of a chosen
// version, and where it is used ("behind" when a workflow still holds an older version of it). A workspace's own module can
// be edited in the editor, given a new version from a file, published and archived (refused with the list of workflows to
// change first while it is in use). A platform module is read only.
import { useState } from 'react'
import { Link, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { useRouteTemplate, useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { formatDate } from '@bcbp-solutions-fzc-llc/frontend-sdk/i18n'
import { canChangeModule } from '../../application/queries/moduleList'
import { workflowBase } from '../../application/queries/paths'
import type { ModuleVersion } from '../../domain/entities/definition'
import type { WorkflowProblem } from '../../domain/entities/problem'
import { APP_ID } from '../../shared/constants/app'
import { Badge, PageHeader, PrimaryButton, SecondaryButton } from '../components/ui'
import IssueList from '../features/common/IssueList'
import { ConfirmDialog } from '../features/detail/VersionDialogs'
import ContractView from '../features/modules/ContractView'
import { moduleFailure, NewVersionDialog } from '../features/modules/ModuleDialogs'
import { useArchiveModule, useContractOf, useModule, useModuleVersions, usePublishVersion, useUsages } from '../features/modules/queries'
import { useDependencies } from '../state/dependencies'
import type { AppShellOutletContext } from '../state/outletContext'

const DAY: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' }
const day = (iso: string | undefined) => (iso ? formatDate(iso, DAY) || iso : '')
const NO_ANSWER: WorkflowProblem = { status: 0, code: '', message: '', fields: [], extras: {} }

export default function ModuleDetailPage() {
  useRouteTemplate('/t/:slug/workflows/modules/:moduleId')
  const t = useT(APP_ID)
  const navigate = useNavigate()
  const location = useLocation()
  const { moduleId = '' } = useParams()
  const listBase = `${workflowBase(location.pathname)}/modules`
  const workflowsBase = workflowBase(location.pathname)
  const { readOnly } = useOutletContext<AppShellOutletContext>()
  const { readProblem, telemetry } = useDependencies()
  const [versionsPage, setVersionsPage] = useState(1)
  const module = useModule(moduleId)
  const versions = useModuleVersions(moduleId, versionsPage)
  const usages = useUsages(moduleId)
  const publish = usePublishVersion(moduleId)
  const archive = useArchiveModule(moduleId)
  const [chosen, setChosen] = useState<string | undefined>(undefined)
  const [publishing, setPublishing] = useState<ModuleVersion | null>(null)
  const [publishProblem, setPublishProblem] = useState<WorkflowProblem | null>(null)
  const [archiving, setArchiving] = useState(false)
  const [archiveProblem, setArchiveProblem] = useState<WorkflowProblem | null>(null)
  const [adding, setAdding] = useState(false)
  const [message, setMessage] = useState<string | null>(() => (location.state as { notice?: string } | null)?.notice ?? null)

  const data = module.data
  const shownVersion = chosen ?? data?.activeVersionId ?? versions.data?.items[0]?.id
  const contract = useContractOf(moduleId, shownVersion)

  if (module.isError) {
    const problem = readProblem(module.error)
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p className="m-0">{problem?.status === 404 ? t('modules.missing') : t('modules.detail.loadFailed')}</p>
        <div className="mt-2 flex gap-2">
          {problem?.status === 404 ? null : <SecondaryButton onClick={() => void module.refetch()}>{t('modules.retry')}</SecondaryButton>}
          <Link to={listBase} className="rounded-lg border border-aura-border bg-aura-surface px-3 py-2 text-sm font-medium text-aura-text no-underline hover:bg-aura-hover">{t('modules.back')}</Link>
        </div>
      </div>
    )
  }
  if (!data) return <p className="text-sm text-aura-muted" aria-busy>{t('modules.loading')}</p>

  const writable = !readOnly && canChangeModule(data)
  const label = (v: ModuleVersion) => (v.versionNumber !== undefined ? t('modules.versionLabel', { version: v.versionNumber }) : t('modules.draftLabel'))

  const doPublish = () =>
    publishing &&
    publish.mutate(publishing.id, {
      onSuccess: () => {
        telemetry.done('publish_module')
        setMessage(t('modules.published', { name: data.name }))
        setPublishing(null)
        setPublishProblem(null)
      },
      onError: (e) => {
        telemetry.failed('publish_module', e)
        setPublishProblem(readProblem(e) ?? NO_ANSWER)
      },
    })
  const doArchive = () =>
    archive.mutate(undefined, {
      onSuccess: () => {
        telemetry.done('archive_module')
        navigate(listBase, { state: { notice: t('modules.archived', { name: data.name }) } })
      },
      onError: (e) => {
        telemetry.failed('archive_module', e)
        setArchiveProblem(readProblem(e) ?? NO_ANSWER)
      },
    })

  return (
    <div>
      <PageHeader
        title={data.name}
        section={data.processId}
        subtitle={data.description}
        actions={
          <>
            <Badge tone={data.scope === 'global' ? 'blue' : 'neutral'}>{data.scope === 'global' ? t('modules.scope.platformBadge') : t('modules.scope.workspaceBadge')}</Badge>
            {!data.activeVersionId ? <Badge tone="amber">{t('modules.active.no')}</Badge> : null}
            {writable ? <Link to={`${listBase}/${moduleId}/edit`} className="rounded-lg bg-aura-primary px-4 py-2 text-sm font-semibold text-white no-underline shadow-login-btn hover:opacity-90">{t('modules.edit')}</Link> : null}
            {writable ? <SecondaryButton onClick={() => setAdding(true)}>{t('modules.newVersion')}</SecondaryButton> : null}
            {writable ? <SecondaryButton onClick={() => { setArchiveProblem(null); setArchiving(true) }}>{t('modules.archive')}</SecondaryButton> : null}
          </>
        }
      />
      {!canChangeModule(data) ? <p className="mb-3 text-sm text-aura-muted">{t('modules.platformReadOnly')}</p> : null}
      <p role="status" aria-live="polite" className={message ? 'mb-3 rounded-lg border border-aura-border bg-aura-surface px-3 py-2 text-sm' : 'sr-only'}>{message}</p>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section aria-label={t('modules.versions')} className="rounded-[18px] border border-white/70 bg-aura-surface shadow-dash p-3">
          <h2 className="mb-2 mt-0 text-sm font-semibold">{t('modules.versions')}</h2>
          {versions.isError ? <p role="alert" className="m-0 text-sm text-aura-danger">{t('modules.versionsFailed')}</p> : null}
          <table className="w-full border-collapse text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-aura-muted">
              <tr>{(['modules.col.version', 'modules.col.status', 'modules.col.published', 'modules.col.actions'] as const).map((h) => <th key={h} className="px-2 py-2 font-semibold">{t(h)}</th>)}</tr>
            </thead>
            <tbody>
              {(versions.data?.items ?? []).map((v) => (
                <tr key={v.id} className="border-t border-aura-border hover:bg-aura-hover">
                  <td className="px-2 py-2 font-medium">{label(v)}{v.id === data.activeVersionId ? <span className="ml-2 text-xs text-aura-muted">{t('modules.activeMark')}</span> : null}</td>
                  <td className="px-2 py-2"><Badge tone={v.status === 'PUBLISHED' ? 'green' : v.status === 'DRAFT' ? 'amber' : 'neutral'}>{v.status === 'PUBLISHED' ? t('modules.status.published') : v.status === 'DRAFT' ? t('modules.status.draft') : t('modules.status.archived')}</Badge></td>
                  <td className="px-2 py-2">{day(v.publishedAt)}</td>
                  <td className="px-2 py-2">
                    <div className="flex flex-wrap gap-1.5">
                      <SecondaryButton ariaLabel={t('modules.contractNamed', { name: label(v) })} onClick={() => setChosen(v.id)}>{t('modules.contract')}</SecondaryButton>
                      {writable && v.status === 'DRAFT' ? <PrimaryButton onClick={() => { setPublishProblem(null); setPublishing(v) }}>{t('modules.publish')}</PrimaryButton> : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {versions.data && versions.data.pagination.totalCount > versions.data.pagination.limit ? (
            <div className="mt-2 flex items-center justify-end gap-2 text-sm text-aura-muted">
              <SecondaryButton disabled={versionsPage <= 1} onClick={() => setVersionsPage((p) => p - 1)}>{t('modules.prev')}</SecondaryButton>
              <SecondaryButton disabled={versionsPage * versions.data.pagination.limit >= versions.data.pagination.totalCount} onClick={() => setVersionsPage((p) => p + 1)}>{t('modules.next')}</SecondaryButton>
            </div>
          ) : null}
        </section>

        <section aria-label={t('modules.contract.title')} className="rounded-[18px] border border-white/70 bg-aura-surface shadow-dash p-3">
          <h2 className="mb-2 mt-0 text-sm font-semibold">{t('modules.contract.title')}</h2>
          {contract.isError ? <p role="alert" className="m-0 text-sm text-aura-danger">{t('modules.contract.failed')}</p> : contract.data ? <ContractView contract={contract.data} /> : <p className="m-0 text-sm text-aura-muted">{shownVersion ? t('modules.loading') : t('modules.contract.noVersion')}</p>}
        </section>
      </div>

      <section aria-label={t('modules.usedBy')} className="mt-4 rounded-[18px] border border-white/70 bg-aura-surface shadow-dash p-3">
        <h2 className="mb-2 mt-0 text-sm font-semibold">{t('modules.usedBy')}</h2>
        {usages.isError ? <p role="alert" className="m-0 text-sm text-aura-danger">{t('modules.usagesFailed')}</p> : null}
        {usages.data && usages.data.length === 0 ? <p className="m-0 text-sm text-aura-muted">{t('modules.unused')}</p> : null}
        <ul className="m-0 list-none p-0 text-sm">
          {(usages.data ?? []).map((u) => (
            <li key={`${u.workflowId}-${u.versionId}`} className="border-t border-aura-border py-1.5">
              <Link to={`${workflowsBase}/${u.workflowId}`} className="text-aura-ink underline">{u.workflowName}</Link>
              {` · ${u.versionNumber !== undefined ? t('modules.versionLabel', { version: u.versionNumber }) : t('modules.draftLabel')} · ${t('modules.usesVersion', { version: u.moduleVersionNumber })}`}
              {u.behind ? <> <Badge tone="amber">{t('modules.behind')}</Badge>{data.activeVersion?.versionNumber !== undefined ? ` ${t('modules.currentIs', { version: data.activeVersion.versionNumber })}` : ''}</> : null}
            </li>
          ))}
        </ul>
        {(usages.data ?? []).some((u) => u.behind) ? <p className="mb-0 mt-2 text-xs text-aura-muted">{t('modules.behindNote')}</p> : null}
      </section>

      {publishing ? (
        <ConfirmDialog
          title={t('modules.publishTitle', { name: label(publishing) })}
          body={
            <>
              {t('modules.publishBody')}
              {publishProblem?.code === 'BPMN_VALIDATION_FAILED' ? <span className="mt-3 block"><IssueList fields={publishProblem.fields} heading={t('modules.err.validation')} /></span> : null}
            </>
          }
          confirm={t('modules.publish')}
          busy={publish.isPending}
          error={publishProblem && publishProblem.code !== 'BPMN_VALIDATION_FAILED' ? moduleFailure(publishProblem, t) : null}
          onConfirm={doPublish}
          onClose={() => setPublishing(null)}
        />
      ) : null}
      {archiving ? (
        <ConfirmDialog
          title={t('modules.archiveTitle', { name: data.name })}
          body={
            <>
              {t('modules.archiveBody')}
              {archiveProblem?.code === 'MODULE_IN_USE' ? (
                <span className="mt-3 block">
                  <span className="block font-medium">{t('modules.inUse')}</span>
                  <span className="block">
                    {(archiveProblem.extras.uses ?? []).map((u) => (
                      <span key={`${u.workflowId}-${u.versionNumber ?? 'draft'}`} className="block">{`${u.workflowKey} · ${u.status === 'DRAFT' ? t('modules.draftLabel') : t('modules.versionLabel', { version: u.versionNumber ?? 0 })}`}</span>
                    ))}
                  </span>
                </span>
              ) : null}
            </>
          }
          confirm={t('modules.archive')}
          busy={archive.isPending}
          error={archiveProblem && archiveProblem.code !== 'MODULE_IN_USE' ? moduleFailure(archiveProblem, t) : null}
          onConfirm={doArchive}
          onClose={() => setArchiving(false)}
        />
      ) : null}
      {adding ? <NewVersionDialog moduleId={moduleId} onClose={() => setAdding(false)} onAdded={() => { setAdding(false); setMessage(t('modules.versionAdded')) }} /> : null}
    </div>
  )
}
