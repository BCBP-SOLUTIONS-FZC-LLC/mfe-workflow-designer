// How a failed D2 action reads to a person (spec §9.2, LLD §11.2). One literal t() per known code; an unknown code is shown
// with the service's own message; a 503 or no answer at all says nothing was changed.
import type { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { WorkflowProblem } from '../../../domain/entities/problem'

type Translate = ReturnType<typeof useT>

export function failureText(problem: WorkflowProblem | null, t: Translate): string {
  if (!problem || problem.status === 0 || problem.status === 503) return t('detail.err.unavailable')
  switch (problem.code) {
    case 'INVALID_VERSION_STATUS':
      return t('detail.err.versionStatus')
    case 'NO_ACTIVE_VERSION':
      return t('detail.err.noActive')
    case 'ACTIVE_INSTANCES_EXIST':
      return t('detail.err.activeInstances')
    case 'DUPLICATE_TEMPLATE_KEY':
      return t('detail.err.duplicateKey')
    case 'PLAN_QUOTA_EXCEEDED':
      return t('detail.err.quota', { limit: problem.extras.limit ?? 0, current: problem.extras.currentCount ?? 0 })
    case 'IDEMPOTENCY_KEY_REPLAY':
    case 'IDEMPOTENCY_REQUEST_IN_PROGRESS':
      // WF-UX-6: the first attempt is still running, or the body changed. Wait and look again; never send it with a new key.
      return t('detail.err.inProgress')
    case 'DENY_TENANT_READ_ONLY':
      // Not an upgrade (commercial spec §9.4): the workspace is read-only until the owner reactivates it.
      return t('detail.err.readOnly')
    case 'FORBIDDEN':
      return t('detail.err.forbidden')
    default:
      return problem.status === 403 ? t('detail.err.forbidden') : t('detail.err.generic', { code: problem.code || String(problem.status) })
  }
}
