// D4, the module library (LLD §7.7, spec D4): the workspace's own modules and the platform's, server-paged, with search and
// scope in the URL. A module with no active version (never published, or archived) is marked as such. Platform modules are
// read only; a workspace's own can be created here and changed on their page.
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom'
import { useRouteTemplate, useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { formatDate } from '@bcbp-solutions-fzc-llc/frontend-sdk/i18n'
import { MODULE_PAGE_SIZE, parseModuleListState, toModuleListParams, type ModuleScopeFilter } from '../../application/queries/moduleList'
import { workflowBase } from '../../application/queries/paths'
import { APP_ID } from '../../shared/constants/app'
import { useDebounced } from '../../shared/hooks/useDebounced'
import FiltersDrawer, { FiltersButton } from '../components/FiltersDrawer'
import { Badge, PageHeader, PrimaryButton, SecondaryButton, SelectInput, TextInput } from '../components/ui'
import { NewModuleDialog } from '../features/modules/ModuleDialogs'
import { useModuleList } from '../features/modules/queries'
import type { AppShellOutletContext } from '../state/outletContext'

const DAY: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' }
const day = (iso: string) => formatDate(iso, DAY) || iso

export default function ModuleLibraryPage() {
  useRouteTemplate('/t/:slug/workflows/modules')
  const t = useT(APP_ID)
  const navigate = useNavigate()
  const base = `${workflowBase(useLocation().pathname)}/modules`
  const { readOnly } = useOutletContext<AppShellOutletContext>()
  const [params, setParams] = useSearchParams()
  const state = parseModuleListState(params)
  const [q, setQ] = useState(state.q)
  const settled = useDebounced(q, 300)
  const list = useModuleList(state)
  const [creating, setCreating] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const activeFilters = (q.trim() !== '' ? 1 : 0) + (state.scope !== 'all' ? 1 : 0)
  // A page that sent the user here (after an archive) can leave a message in the navigation state.
  const notice = (useLocation().state as { notice?: string } | null)?.notice ?? null

  useEffect(() => {
    if (settled !== state.q) setParams(toModuleListParams({ ...state, q: settled, page: 1 }), { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled])

  const items = list.data?.items ?? []
  const total = list.data?.pagination.totalCount ?? 0
  const pages = Math.max(1, Math.ceil(total / (list.data?.pagination.limit ?? MODULE_PAGE_SIZE)))
  const go = (next: Partial<typeof state>) => setParams(toModuleListParams({ ...state, ...next }), { replace: true })

  return (
    <div>
      <PageHeader title={t('modules.title')} subtitle={t('modules.subtitle')} actions={
          <>
            <FiltersButton label={t('list.filters')} active={activeFilters} expanded={filtersOpen} onClick={() => setFiltersOpen(true)} />
            <PrimaryButton disabled={readOnly} onClick={() => setCreating(true)}>{t('modules.create')}</PrimaryButton>
          </>
        }
      />
      <p role="status" aria-live="polite" className={notice ? 'mb-3 rounded-lg border border-aura-border bg-aura-surface px-3 py-2 text-sm' : 'sr-only'}>{notice}</p>
      {filtersOpen ? (
        <FiltersDrawer
          title={t('list.filters')}
          closeLabel={t('list.closeFilters')}
          clearLabel={t('list.clearFilters')}
          applyLabel={t('list.applyFilters')}
          canClear={activeFilters > 0}
          onClear={() => {
            setQ('')
            go({ scope: 'all', q: '', page: 1 })
          }}
          onClose={() => setFiltersOpen(false)}
        >
        <div className="space-y-5">
            <TextInput label={t('modules.search')} value={q} onChange={setQ} placeholder={t('modules.searchPlaceholder')} />
            <SelectInput
              label={t('modules.scope')}
              value={state.scope}
              onChange={(scope) => go({ scope: scope as ModuleScopeFilter, page: 1 })}
              options={[
                { value: 'all', label: t('modules.scope.all') },
                { value: 'tenant', label: t('modules.scope.tenant') },
                { value: 'global', label: t('modules.scope.global') },
              ]}
            />
          </div>
        </FiltersDrawer>
      ) : null}
      {list.isError ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="m-0">{t('modules.loadFailed')}</p>
          <div className="mt-2"><SecondaryButton onClick={() => void list.refetch()}>{t('modules.retry')}</SecondaryButton></div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[18px] border border-white/70 bg-aura-surface shadow-dash" aria-busy={list.isFetching}>
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-aura-muted">
              <tr>
                {(['modules.col.name', 'modules.col.scope', 'modules.col.process', 'modules.col.active', 'modules.col.updated'] as const).map((h) => (
                  <th key={h} className="px-3 py-3 font-semibold">{t(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.isPending ? (
                <tr><td colSpan={5} className="px-3 py-8 text-center text-aura-muted">{t('modules.loading')}</td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={5} className="px-3 py-8 text-center text-aura-muted">{state.q || state.scope !== 'all' ? t('modules.emptyFiltered') : t('modules.empty')}</td></tr>
              ) : (
                items.map((m) => (
                  <tr key={m.id} className="border-t border-aura-border hover:bg-aura-hover">
                    <td className="px-3 py-3 font-medium"><Link to={`${base}/${m.id}`} className="text-aura-ink no-underline">{m.name}</Link></td>
                    <td className="px-3 py-3"><Badge tone={m.scope === 'global' ? 'blue' : 'neutral'}>{m.scope === 'global' ? t('modules.scope.platformBadge') : t('modules.scope.workspaceBadge')}</Badge></td>
                    <td className="px-3 py-3 text-aura-muted">{m.processId}</td>
                    <td className="px-3 py-3">{m.activeVersionId ? t('modules.active.yes') : <Badge tone="amber">{t('modules.active.no')}</Badge>}</td>
                    <td className="px-3 py-3">{day(m.updatedAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
      {list.data ? (
        <div className="mt-3 flex items-center justify-end gap-2 text-sm text-aura-muted">
          <SecondaryButton disabled={state.page <= 1} onClick={() => go({ page: state.page - 1 })}>{t('modules.prev')}</SecondaryButton>
          <span>{t('modules.page', { page: state.page, pages })}</span>
          <SecondaryButton disabled={state.page >= pages} onClick={() => go({ page: state.page + 1 })}>{t('modules.next')}</SecondaryButton>
        </div>
      ) : null}
      {creating ? <NewModuleDialog onClose={() => setCreating(false)} onCreated={(id) => navigate(`${base}/${id}`, { state: { notice: t('modules.created') } })} /> : null}
    </div>
  )
}
