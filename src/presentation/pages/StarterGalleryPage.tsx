// D5, the starter gallery (LLD §7.7, spec D5): a workspace's own and the platform's ready-made diagrams, as cards by category
// with a picture of each. "Use" opens New workflow with that starter chosen; a workspace's own starter can be uploaded here,
// saved from a version (D2) and deleted. The platform's starters are read only.
import { useEffect, useState } from 'react'
import { Link, useLocation, useOutletContext, useSearchParams } from 'react-router-dom'
import { useRouteTemplate, useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { workflowBase } from '../../application/queries/paths'
import { canDeleteStarter, groupByCategory, parseGalleryState, toGalleryParams } from '../../application/queries/starterGallery'
import type { Starter } from '../../domain/entities/definition'
import { APP_ID } from '../../shared/constants/app'
import { useDebounced } from '../../shared/hooks/useDebounced'
import FiltersDrawer, { FiltersButton } from '../components/FiltersDrawer'
import { Badge, DangerButton, PageHeader, PrimaryButton, SecondaryButton, TextInput } from '../components/ui'
import { failureText } from '../features/detail/failure'
import { ConfirmDialog } from '../features/detail/VersionDialogs'
import { useDeleteStarter, useGallery } from '../features/starters/queries'
import StarterThumbnail from '../features/starters/StarterThumbnail'
import UploadStarterDialog from '../features/starters/UploadStarterDialog'
import { useDependencies } from '../state/dependencies'
import type { AppShellOutletContext } from '../state/outletContext'

export default function StarterGalleryPage() {
  useRouteTemplate('/t/:slug/workflows/starters')
  const t = useT(APP_ID)
  const location = useLocation()
  const base = workflowBase(location.pathname)
  const { readOnly } = useOutletContext<AppShellOutletContext>()
  const { readProblem, telemetry } = useDependencies()
  const [params, setParams] = useSearchParams()
  const state = parseGalleryState(params)
  const [q, setQ] = useState(state.q)
  const [category, setCategory] = useState(state.category)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const activeFilters = (q.trim() !== '' ? 1 : 0) + (category.trim() !== '' ? 1 : 0)
  const settledQ = useDebounced(q, 300)
  const settledCategory = useDebounced(category, 300)
  const gallery = useGallery(state)
  const remove = useDeleteStarter()
  const [uploading, setUploading] = useState(false)
  const [deleting, setDeleting] = useState<Starter | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    if (settledQ !== state.q || settledCategory !== state.category) setParams(toGalleryParams({ page: 1, q: settledQ, category: settledCategory }), { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settledQ, settledCategory])

  const items = gallery.data?.items ?? []
  const total = gallery.data?.pagination.totalCount ?? 0
  const pages = Math.max(1, Math.ceil(total / (gallery.data?.pagination.limit ?? 12)))
  const go = (page: number) => setParams(toGalleryParams({ ...state, page }), { replace: true })

  const doDelete = () =>
    deleting &&
    remove.mutate(deleting.id, {
      onSuccess: () => {
        telemetry.done('delete_starter')
        setMessage(t('starters.deleted', { name: deleting.name }))
        setDeleting(null)
        setError(null)
      },
      onError: (e) => {
        telemetry.failed('delete_starter', e)
        setError(failureText(readProblem(e), t))
      },
    })

  return (
    <div>
      <PageHeader
        title={t('starters.title')}
        subtitle={t('starters.subtitle')}
        actions={
          <>
            <FiltersButton label={t('list.filters')} active={activeFilters} expanded={filtersOpen} onClick={() => setFiltersOpen(true)} />
            <PrimaryButton disabled={readOnly} onClick={() => setUploading(true)}>{t('starters.upload')}</PrimaryButton>
          </>
        }
      />
      <p role="status" aria-live="polite" className={message ? 'mb-3 rounded-lg border border-aura-border bg-aura-surface px-3 py-2 text-sm' : 'sr-only'}>{message}</p>
      {filtersOpen ? (
        <FiltersDrawer
          title={t('list.filters')}
          closeLabel={t('list.closeFilters')}
          clearLabel={t('list.clearFilters')}
          applyLabel={t('list.applyFilters')}
          canClear={activeFilters > 0}
          onClear={() => {
            setQ('')
            setCategory('')
          }}
          onClose={() => setFiltersOpen(false)}
        >
          <div className="space-y-5">
            <TextInput label={t('starters.search')} value={q} onChange={setQ} placeholder={t('starters.searchPlaceholder')} />
            <TextInput label={t('starters.category')} value={category} onChange={setCategory} />
          </div>
        </FiltersDrawer>
      ) : null}

      {gallery.isError ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="m-0">{t('starters.loadFailed')}</p>
          <div className="mt-2"><SecondaryButton onClick={() => void gallery.refetch()}>{t('starters.retry')}</SecondaryButton></div>
        </div>
      ) : gallery.isPending ? (
        <p className="text-sm text-aura-muted" aria-busy>{t('starters.loading')}</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-aura-muted">{state.q || state.category ? t('starters.emptyFiltered') : t('starters.empty')}</p>
      ) : (
        groupByCategory(items).map((group) => (
          <section key={group.category} aria-label={group.category || t('starters.uncategorised')} className="mb-6">
            <h2 className="mb-2 mt-0 text-sm font-semibold">{group.category || t('starters.uncategorised')}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {group.starters.map((starter) => (
                <article key={starter.id} aria-label={starter.name} className="flex flex-col gap-2 rounded-[18px] border border-white/70 bg-aura-surface shadow-dash p-3">
                  <StarterThumbnail xml={starter.bpmnXml} />
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="m-0 text-sm font-semibold">{starter.name}</h3>
                    <Badge tone={starter.scope === 'global' ? 'blue' : 'neutral'}>{starter.scope === 'global' ? t('starters.scope.global') : t('starters.scope.tenant')}</Badge>
                  </div>
                  {starter.description ? <p className="m-0 text-xs text-aura-muted">{starter.description}</p> : null}
                  <div className="mt-auto flex flex-wrap gap-2">
                    {!readOnly ? (
                      <Link to={`${base}/new?starter=${starter.id}`} aria-label={t('starters.useNamed', { name: starter.name })} className="rounded-lg bg-aura-primary px-4 py-2 text-sm font-semibold text-white no-underline shadow-login-btn hover:opacity-90">
                        {t('starters.use')}
                      </Link>
                    ) : null}
                    {!readOnly && canDeleteStarter(starter) ? (
                      <DangerButton ariaLabel={t('starters.deleteNamed', { name: starter.name })} onClick={() => { setError(null); setDeleting(starter) }}>{t('starters.delete')}</DangerButton>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))
      )}

      {gallery.data ? (
        <div className="mt-3 flex items-center justify-end gap-2 text-sm text-aura-muted">
          <SecondaryButton disabled={state.page <= 1} onClick={() => go(state.page - 1)}>{t('starters.prev')}</SecondaryButton>
          <span>{t('starters.page', { page: state.page, pages })}</span>
          <SecondaryButton disabled={state.page >= pages} onClick={() => go(state.page + 1)}>{t('starters.next')}</SecondaryButton>
        </div>
      ) : null}

      {uploading ? <UploadStarterDialog onClose={() => setUploading(false)} onUploaded={(name) => { setUploading(false); setMessage(t('starters.uploaded', { name })) }} /> : null}
      {deleting ? <ConfirmDialog title={t('starters.deleteTitle', { name: deleting.name })} body={t('starters.deleteBody')} confirm={t('starters.delete')} danger busy={remove.isPending} error={error} onConfirm={doDelete} onClose={() => setDeleting(null)} /> : null}
    </div>
  )
}
