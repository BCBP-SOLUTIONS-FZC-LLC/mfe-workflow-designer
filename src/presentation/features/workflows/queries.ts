// D1's server state: the list, the "Needs attention" count and the create call (LLD §7.1, §10). Each user intent mints one
// Idempotency-Key, kept while the same dialog is retried and replaced once the call has succeeded.
import { useCallback, useRef } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../../application/queries/keys'
import { toWorkflowFilter, type WorkflowListState } from '../../../application/queries/workflowList'
import type { NewWorkflow } from '../../../domain/repositories/WorkflowPort'
import { parseIdempotencyKey, type IdempotencyKey } from '../../../domain/value-objects/ids'
import { useDependencies } from '../../state/dependencies'

export function useWorkflowList(state: WorkflowListState) {
  const { workspace, workflows } = useDependencies()
  const filter = toWorkflowFilter(state)
  return useQuery({
    queryKey: queryKeys.workflowList(workspace, filter),
    queryFn: ({ signal }) => workflows.list(filter, signal),
    placeholderData: keepPreviousData,
  })
}

/** How many workflows need attention (one extra call, `limit=1`): the number on the filter chip. */
export function useAttentionCount() {
  const { workspace, workflows } = useDependencies()
  return useQuery({
    queryKey: queryKeys.attentionCount(workspace),
    queryFn: ({ signal }) => workflows.list({ isValid: false, limit: 1 }, signal),
    select: (page) => page.pagination.totalCount,
  })
}

export function useStarters(enabled: boolean) {
  const { workspace, starters } = useDependencies()
  const filter = { page: 1, limit: 100 }
  return useQuery({ queryKey: queryKeys.starterList(workspace, filter), queryFn: ({ signal }) => starters.list(filter, signal), enabled })
}

/** One Idempotency-Key per user intent: the same key until `renew()`, which the caller calls after a success. */
export function useIntentKey(): { current: () => IdempotencyKey; renew: () => void } {
  const ref = useRef<IdempotencyKey | null>(null)
  const make = (): IdempotencyKey => parseIdempotencyKey(crypto.randomUUID()) as IdempotencyKey
  const current = useCallback(() => (ref.current ??= make()), [])
  const renew = useCallback(() => {
    ref.current = null
  }, [])
  return { current, renew }
}

export function useCreateWorkflow() {
  const { workspace, workflows } = useDependencies()
  const queries = useQueryClient()
  const intent = useIntentKey()
  const mutation = useMutation({
    mutationFn: (input: NewWorkflow) => workflows.create(input, intent.current()),
    onSuccess: () => {
      intent.renew()
      void queries.invalidateQueries({ queryKey: queryKeys.workflows(workspace) })
    },
  })
  return { ...mutation, renewIntent: intent.renew }
}
