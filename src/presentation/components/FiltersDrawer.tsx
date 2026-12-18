// The filters of a list page, as the dashboard's: a "Filters" button with a count in the page header, and a drawer on the end
// side with stacked fields, Clear on the left and Apply on the right. A scrim, the X and Escape close it; focus stays inside.
import { useRef, type ReactNode } from 'react'
import { useFocusTrap } from '../../shared/hooks/useFocusTrap'
import { PrimaryButton, SecondaryButton } from './ui'

export function FiltersButton({ label, active, expanded, onClick }: { label: string; active: number; expanded: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      data-filters-trigger
      aria-expanded={expanded}
      onClick={onClick}
      className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--shell-filter-color,var(--aura-primary-ink))] bg-aura-surface px-3 py-2.5 text-sm font-medium text-[var(--shell-filter-color,var(--aura-primary-ink))] hover:bg-aura-hover"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 text-current" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 5h18l-7 8v6l-4-2v-4L3 5z" />
      </svg>
      {label}
      {active > 0 ? <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-aura-secondary px-1 text-[0.65rem] font-bold text-white">{active}</span> : null}
    </button>
  )
}

export default function FiltersDrawer({
  title,
  closeLabel,
  clearLabel,
  applyLabel,
  canClear,
  onClear,
  onClose,
  children,
}: {
  title: string
  closeLabel: string
  clearLabel: string
  applyLabel: string
  canClear: boolean
  onClear: () => void
  onClose: () => void
  children: ReactNode
}) {
  const panel = useRef<HTMLElement>(null)
  useFocusTrap(panel, onClose)
  return (
    <>
      <button type="button" className="fixed inset-0 z-40 cursor-default bg-black/30" aria-label={closeLabel} tabIndex={-1} onClick={onClose} />
      <aside
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="workflow-filters-title"
        className="fixed inset-y-0 end-0 z-50 flex w-[min(100%,20rem)] flex-col border-s border-aura-border bg-aura-surface shadow-[0_8px_30px_rgba(0,0,0,0.08)]"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-aura-border px-5 py-4">
          <h2 id="workflow-filters-title" className="m-0 text-lg font-bold tracking-tight text-aura-text">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="-me-1 cursor-pointer rounded-md p-1.5 text-aura-muted hover:bg-aura-hover">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-aura-border px-5 py-4">
          <SecondaryButton disabled={!canClear} onClick={onClear}>
            {clearLabel}
          </SecondaryButton>
          <PrimaryButton onClick={onClose}>
            <span className="inline-flex items-center gap-2">
              {applyLabel}
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
            </span>
          </PrimaryButton>
        </div>
      </aside>
    </>
  )
}
