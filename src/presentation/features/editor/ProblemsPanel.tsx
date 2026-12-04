// The problems panel (LLD §7.4, spec 7.7): every issue the service found, errors first, with friendly text for a known code
// and the service's own message otherwise. An issue that names an element can be clicked (or reached by keyboard) to select
// it on the canvas; an issue about the whole document has no element.
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { BpmnIssue } from '../../../domain/entities/definition'
import { issueTextKey } from '../../../domain/rules/definition'
import { APP_ID } from '../../../shared/constants/app'

export default function ProblemsPanel({ issues, validating, failed, onSelect }: { issues: BpmnIssue[] | null; validating: boolean; failed: boolean; onSelect: (nodeId: string) => void }) {
  const t = useT(APP_ID)
  const sorted = [...(issues ?? [])].sort((a, b) => Number(b.severity === 'error') - Number(a.severity === 'error'))
  const errors = sorted.filter((i) => i.severity === 'error').length
  return (
    <section aria-label={t('editor.problems.title')} aria-busy={validating} className="rounded-[18px] border border-white/70 bg-aura-surface shadow-dash p-3 text-sm">
      <h2 className="m-0 mb-2 text-sm font-semibold">{t('editor.problems.title')}</h2>
      {failed ? <p role="alert" className="m-0 mb-2 text-xs text-aura-warning">{t('editor.problems.failed')}</p> : null}
      {issues === null ? (
        <p className="m-0 text-aura-muted">{validating ? t('editor.problems.checking') : t('editor.problems.none')}</p>
      ) : sorted.length === 0 ? (
        <p className="m-0 text-aura-muted">{t('editor.problems.clean')}</p>
      ) : (
        <>
          <p className="m-0 mb-2 text-xs text-aura-muted">{t('editor.problems.count', { count: errors })}</p>
          <ul className="m-0 list-none p-0">
            {sorted.map((issue, index) => {
              const key = issueTextKey(issue.code)
              const text = key ? t(key) : issue.message
              const error = issue.severity === 'error'
              return (
                <li key={`${issue.nodeId}-${issue.code}-${index}`} className="border-t border-aura-border py-1.5">
                  <span className={`mr-1 rounded px-1 text-[11px] font-semibold ${error ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'}`}>{error ? t('editor.problems.error') : t('editor.problems.warning')}</span>
                  {issue.nodeId ? (
                    <button type="button" className="cursor-pointer border-0 bg-transparent p-0 text-left text-aura-ink underline" onClick={() => onSelect(issue.nodeId)}>
                      {`${issue.nodeId}: ${text}`}
                    </button>
                  ) : (
                    <span>{text}</span>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
