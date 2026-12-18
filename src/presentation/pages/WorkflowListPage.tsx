// D1, the workflow list (LLD §7.1, spec D1): server-paged, with the filters in the URL, a derived status chip, a "Needs
// attention" chip, and the New workflow dialog. Columns are what the list returns: no validity, stage binding or published
// by/at (WF-FE-Q8, Q4).
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom'
import { useRouteTemplate, useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { formatDate } from '@bcbp-solutions-fzc-llc/frontend-sdk/i18n'
import { workflowBase } from '../../application/queries/paths'
import { pageCount, parseListState, toListParams, withFilter, type DraftFilter, type StatusFilter } from '../../application/queries/workflowList'
import { derivedStatus } from '../../domain/rules/definition'
import type { WorkflowSummary } from '../../domain/entities/definition'
import { APP_ID } from '../../shared/constants/app'
import { useDebounced } from '../../shared/hooks/useDebounced'
import { Badge, PageHeader, PrimaryButton, SecondaryButton, SelectInput, TextInput } from '../components/ui'
import FiltersDrawer, { FiltersButton } from '../components/FiltersDrawer'
import NewWorkflowDialog from '../features/workflows/NewWorkflowDialog'
import { useAttentionCount, useWorkflowList } from '../features/workflows/queries'
import type { AppShellOutletContext } from '../state/outletContext'

const DAY: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' }
const day = (iso: string) => formatDate(iso, DAY) || iso

export default function WorkflowListPage({ creating = false }: { creating?: boolean }) {
  useRouteTemplate('/t/:slug/workflows')
  const t = useT(APP_ID)
  const navigate = useNavigate()
  const location = useLocation()
  const base = workflowBase(location.pathname)
  const { readOnly } = useOutletContext<AppShellOutletContext>()
  const [params, setParams] = useSearchParams()
  const state = parseListState(params)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [search, setSearch] = useState(state.search)
  const settled = useDebounced(search, 300)
  const list = useWorkflowList(state)
  const attention = useAttentionCount()

  const update = (next: ReturnType<typeof parseListState>) => setParams(toListParams(next), { replace: true })

  // The search box is typed into freely; the URL, and so the query, follows 300 ms after the last key.
  useEffect(() => {
    if (settled !== state.search) update(withFilter(state, { search: settled }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled])

  const open = creating || dialogOpen
  const close = () => {
    setDialogOpen(false)
    if (creating) navigate(base)
  }

  const rows = list.data?.items ?? []
  const total = list.data?.pagination.totalCount ?? 0
  const pages = pageCount(total, list.data?.pagination.limit)
  // What the Filters button counts: the search and the two selects (the "needs attention" chip shows its own state).
  const activeFilters = (state.search !== '' ? 1 : 0) + (state.status !== 'all' ? 1 : 0) + (state.draft !== 'all' ? 1 : 0)
  const clearFilters = () => {
    setSearch('')
    update(withFilter(state, { search: '', status: 'all', draft: 'all' }))
  }
  const filtered = state.search !== '' || state.status !== 'all' || state.draft !== 'all' || state.needsAttention

  return (
    <div>
      <PageHeader
        title={t('list.title')}
        section={t('list.section')}
        subtitle={t('list.subtitle')}
        actions={
          <>
            <FiltersButton label={t('list.filters')} active={activeFilters} expanded={filtersOpen} onClick={() => setFiltersOpen(true)} />
            <PrimaryButton disabled={readOnly} onClick={() => setDialogOpen(true)}>{t('list.create')}</PrimaryButton>
          </>
        }
      />
      {readOnly ? <p className="mb-3 text-sm text-aura-muted">{t('list.readOnly')}</p> : null}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={state.needsAttention}
          title={t('list.attentionHint')}
          onClick={() => update(withFilter(state, { needsAttention: !state.needsAttention }))}
          className={`rounded-full border px-3 py-1 text-xs font-medium ${state.needsAttention ? 'border-red-300 bg-red-50 text-red-800' : 'border-aura-border bg-aura-surface text-aura-muted hover:bg-aura-hover'}`}
        >
          {attention.data !== undefined ? t('list.attentionCount', { count: attention.data }) : t('list.attention')}
        </button>
      </div>

      {list.isError ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="m-0">{t('list.loadFailed')}</p>
          <div className="mt-2">
            <SecondaryButton onClick={() => void list.refetch()}>{t('list.retry')}</SecondaryButton>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[18px] border border-white/70 bg-aura-surface shadow-dash" aria-busy={list.isFetching}>
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-aura-muted">
              <tr>
                {(['list.col.name', 'list.col.key', 'list.col.status', 'list.col.draft', 'list.col.created', 'list.col.updated'] as const).map((heading) => (
                  <th key={heading} className="px-3 py-3 font-semibold">
                    {t(heading)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.isPending ? (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-aura-muted">
                    {t('list.loading')}
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-aura-muted">
                    {filtered ? t('list.emptyFiltered') : t('list.empty')}
                  </td>
                </tr>
              ) : (
                rows.map((workflow) => <Row key={workflow.id} workflow={workflow} base={base} />)
              )}
            </tbody>
          </table>
        </div>
      )}

      {list.data ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-aura-muted">
          <span>{t('list.total', { count: total })}</span>
          <div className="flex items-center gap-2">
            <SecondaryButton disabled={state.page <= 1} onClick={() => update({ ...state, page: state.page - 1 })}>
              {t('list.prev')}
            </SecondaryButton>
            <span>{t('list.page', { page: state.page, pages })}</span>
            <SecondaryButton disabled={state.page >= pages} onClick={() => update({ ...state, page: state.page + 1 })}>
              {t('list.next')}
            </SecondaryButton>
          </div>
        </div>
      ) : null}

      {filtersOpen ? (
        <FiltersDrawer
          title={t('list.filters')}
          closeLabel={t('list.closeFilters')}
          clearLabel={t('list.clearFilters')}
          applyLabel={t('list.applyFilters')}
          canClear={activeFilters > 0}
          onClear={clearFilters}
          onClose={() => setFiltersOpen(false)}
        >
        <div className="space-y-5">
            <TextInput label={t('list.search')} value={search} onChange={setSearch} placeholder={t('list.searchPlaceholder')} />
            <SelectInput
              label={t('list.status')}
              value={state.status}
              onChange={(value) => update(withFilter(state, { status: value as StatusFilter }))}
              options={[
                { value: 'all', label: t('list.status.all') },
                { value: 'active', label: t('list.status.active') },
                { value: 'archived', label: t('list.status.archived') },
              ]}
            />
            <SelectInput
              label={t('list.draft')}
              value={state.draft}
              onChange={(value) => update(withFilter(state, { draft: value as DraftFilter }))}
              options={[
                { value: 'all', label: t('list.draft.any') },
                { value: 'yes', label: t('list.draft.yes') },
                { value: 'no', label: t('list.draft.no') },
              ]}
            />
          </div>
        </FiltersDrawer>
      ) : null}

      {open ? <NewWorkflowDialog starterId={params.get('starter') ?? ''} onClose={close} onCreated={(id) => navigate(`${base}/${id}/edit`)} /> : null}
    </div>
  )
}

function Row({ workflow, base }: { workflow: WorkflowSummary; base: string }) {
  const t = useT(APP_ID)
  const status = derivedStatus(workflow)
  return (
    <tr className="border-t border-aura-border hover:bg-aura-hover">
      <td className="px-3 py-3 font-medium">
        <Link to={`${base}/${workflow.id}`} className="block text-aura-ink no-underline">
          {workflow.name}
        </Link>
      </td>
      <td className="px-3 py-3 text-aura-muted">{workflow.key}</td>
      <td className="px-3 py-3">
        {status.kind === 'published' ? (
          <Badge tone="green">{t('list.chip.published', { version: status.versionNumber })}</Badge>
        ) : status.kind === 'draft' ? (
          <Badge tone="amber">{t('list.chip.draft')}</Badge>
        ) : (
          <Badge tone="neutral">{t('list.chip.archived')}</Badge>
        )}
      </td>
      <td className="px-3 py-3">{workflow.hasDraft ? t('list.draftInProgress') : t('list.noDraft')}</td>
      <td className="px-3 py-3">{day(workflow.createdAt)}</td>
      <td className="px-3 py-3">{day(workflow.updatedAt)}</td>
    </tr>
  )
}
