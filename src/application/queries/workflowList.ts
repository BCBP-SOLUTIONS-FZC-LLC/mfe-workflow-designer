// D1's list state lives in the URL (LLD §7.1): page, search, status, draft and "Needs attention". These turn the URL into
// a filter for the Definition Service and back, so a link or a reload shows the same list. Pure.
import type { WorkflowFilter } from '../../domain/repositories/WorkflowPort'

export const LIST_PAGE_SIZE = 20

export type StatusFilter = 'all' | 'active' | 'archived'
export type DraftFilter = 'all' | 'yes' | 'no'

export type WorkflowListState = {
  page: number
  search: string
  status: StatusFilter
  draft: DraftFilter
  /** The active version is invalid (`is_valid=false`): a person left the department. */
  needsAttention: boolean
}

export const DEFAULT_LIST_STATE: WorkflowListState = { page: 1, search: '', status: 'all', draft: 'all', needsAttention: false }

const STATUSES: readonly StatusFilter[] = ['all', 'active', 'archived']
const DRAFTS: readonly DraftFilter[] = ['all', 'yes', 'no']

/** What a URL says, with anything unreadable falling back to the default (a hand-edited link never breaks the page). */
export function parseListState(params: URLSearchParams): WorkflowListState {
  const page = Number(params.get('page'))
  const status = params.get('status') as StatusFilter
  const draft = params.get('draft') as DraftFilter
  return {
    page: Number.isInteger(page) && page >= 1 ? page : 1,
    search: params.get('q') ?? '',
    status: STATUSES.includes(status) ? status : 'all',
    draft: DRAFTS.includes(draft) ? draft : 'all',
    needsAttention: params.get('attention') === '1',
  }
}

/** Only what differs from the default goes in the URL. */
export function toListParams(state: WorkflowListState): URLSearchParams {
  const params = new URLSearchParams()
  if (state.page > 1) params.set('page', String(state.page))
  if (state.search) params.set('q', state.search)
  if (state.status !== 'all') params.set('status', state.status)
  if (state.draft !== 'all') params.set('draft', state.draft)
  if (state.needsAttention) params.set('attention', '1')
  return params
}

/** The Definition Service filter. `status=active` means "has an active version"; `archived` means "has none". */
export function toWorkflowFilter(state: WorkflowListState): WorkflowFilter {
  return {
    page: state.page,
    limit: LIST_PAGE_SIZE,
    ...(state.search ? { search: state.search } : {}),
    ...(state.status !== 'all' ? { status: state.status } : {}),
    ...(state.draft !== 'all' ? { hasDraft: state.draft === 'yes' } : {}),
    ...(state.needsAttention ? { isValid: false } : {}),
  }
}

/** A change to a filter starts again from page 1; a page change keeps the rest. */
export function withFilter(state: WorkflowListState, change: Partial<Omit<WorkflowListState, 'page'>>): WorkflowListState {
  return { ...state, ...change, page: 1 }
}

export function pageCount(totalCount: number, limit: number = LIST_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(totalCount / limit))
}
