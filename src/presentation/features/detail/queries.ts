// D2's server state (LLD §7.2, §10): the workflow, its versions (paged), a version's nodes, a diff, the people behind the
// IDs, the runs, and the actions. A published version never changes, so its nodes and BPMN are kept for the session.
import { useCallback, useRef } from 'react'
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../../application/queries/keys'
import type { CloneInput } from '../../../domain/repositories/VersionPort'
import { parseIdempotencyKey, type IdempotencyKey } from '../../../domain/value-objects/ids'
import { useDependencies } from '../../state/dependencies'

export const VERSIONS_PAGE = 20

export function useWorkflow(id: string) {
  const { workspace, workflows } = useDependencies()
  return useQuery({ queryKey: queryKeys.workflow(workspace, id), queryFn: ({ signal }) => workflows.get(id, signal) })
}

export function useVersionList(id: string, page: number) {
  const { workspace, versions } = useDependencies()
  return useQuery({
    queryKey: queryKeys.versions(workspace, id, page),
    queryFn: ({ signal }) => versions.list(id, { page, limit: VERSIONS_PAGE }, signal),
    placeholderData: keepPreviousData,
  })
}

export function useVersion(workflowId: string, versionId: string | undefined) {
  const { workspace, versions } = useDependencies()
  return useQuery({
    queryKey: queryKeys.version(workspace, workflowId, versionId ?? ''),
    queryFn: ({ signal }) => versions.get(workflowId, versionId!, signal),
    enabled: versionId !== undefined,
  })
}

/** A published version is frozen, so what it says is kept for the session. */
export function useNodes(workflowId: string, versionId: string | undefined) {
  const { workspace, versions } = useDependencies()
  return useQuery({
    queryKey: queryKeys.nodes(workspace, versionId ?? ''),
    queryFn: ({ signal }) => versions.nodes(workflowId, versionId!, signal),
    enabled: versionId !== undefined,
    staleTime: Infinity,
  })
}

export function useDiff(workflowId: string, base: string | undefined, target: string | undefined) {
  const { workspace, versions } = useDependencies()
  return useQuery({
    queryKey: queryKeys.diff(workspace, workflowId, base ?? '', target ?? ''),
    queryFn: ({ signal }) => versions.diff(workflowId, base!, target!, signal),
    enabled: base !== undefined && target !== undefined && base !== target,
  })
}

/** Names for user IDs (`POST /users:batch`, at most 200 per call). An unknown ID is simply not in the map. */
export function usePeople(ids: readonly string[]) {
  const { workspace, people } = useDependencies()
  const unique = [...new Set(ids)].slice(0, 200)
  return useQuery({
    queryKey: queryKeys.people(workspace, unique),
    queryFn: async ({ signal }) => new Map((await people.users(unique, signal)).users.map((u) => [u.userId, u.displayName])),
    enabled: unique.length > 0,
    staleTime: 5 * 60_000,
  })
}

/** The tenant's own label for each level (IAM P-12). Falls back to the code when it cannot be read. */
export function useLevelLabels() {
  const { workspace, people } = useDependencies()
  return useQuery({
    queryKey: queryKeys.levelLabels(workspace),
    queryFn: async ({ signal }) => new Map((await people.levelLabels(signal)).map((l) => [l.roleCode, l.displayName])),
    staleTime: 5 * 60_000,
  })
}

/** Runs of a version, newest first, a page at a time (Execution `GET /instances`, cursor paging: the list ends only when `next_cursor` is absent). */
export function useRuns(versionId: string | undefined, enabled: boolean) {
  const { workspace, runs } = useDependencies()
  return useInfiniteQuery({
    queryKey: queryKeys.runs(workspace, versionId ?? '', 'RUNNING'),
    queryFn: ({ pageParam, signal }) => runs.runs(versionId!, { status: 'RUNNING', limit: 25, ...(pageParam ? { cursor: pageParam } : {}) }, signal),
    initialPageParam: '',
    getNextPageParam: (last) => last.nextCursor,
    enabled: enabled && versionId !== undefined,
  })
}

/** One Idempotency-Key per user intent: the same until `renew()`. */
export function useIntent(): { current: () => IdempotencyKey; renew: () => void } {
  const ref = useRef<IdempotencyKey | null>(null)
  const current = useCallback(() => (ref.current ??= parseIdempotencyKey(crypto.randomUUID()) as IdempotencyKey), [])
  const renew = useCallback(() => {
    ref.current = null
  }, [])
  return { current, renew }
}

function useRefresh() {
  const { workspace } = useDependencies()
  const queries = useQueryClient()
  // Every workflow query of this workspace: the detail, its versions and the list (its row changes too).
  return () => queries.invalidateQueries({ queryKey: queryKeys.workflows(workspace) })
}

export function usePromote(workflowId: string) {
  const { versions } = useDependencies()
  const intent = useIntent()
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (versionId: string) => versions.promote(workflowId, versionId, intent.current()),
    onSuccess: async () => {
      intent.renew()
      await refresh()
    },
  })
}

export function useClone(workflowId: string) {
  const { versions } = useDependencies()
  const intent = useIntent()
  const mutation = useMutation({
    mutationFn: (input: { versionId: string; clone: CloneInput }) => versions.clone(workflowId, input.versionId, input.clone, intent.current()),
    onSuccess: () => intent.renew(),
  })
  return { ...mutation, renewIntent: intent.renew }
}

export function useSaveAsStarter() {
  const { starters } = useDependencies()
  const intent = useIntent()
  const mutation = useMutation({
    mutationFn: (input: { versionId: string; name: string; description?: string; category?: string }) =>
      starters.fromVersion(input.versionId, { name: input.name, ...(input.description ? { description: input.description } : {}), ...(input.category ? { category: input.category } : {}) }, intent.current()),
    onSuccess: () => intent.renew(),
  })
  return { ...mutation, renewIntent: intent.renew }
}

export function useArchive(workflowId: string) {
  const { workflows } = useDependencies()
  const intent = useIntent()
  const refresh = useRefresh()
  return useMutation({
    mutationFn: () => workflows.archive(workflowId, intent.current()),
    onSuccess: async () => {
      intent.renew()
      await refresh()
    },
  })
}

export function useStartDraft(workflowId: string) {
  const { drafts } = useDependencies()
  const intent = useIntent()
  const refresh = useRefresh()
  return useMutation({
    mutationFn: () => drafts.init(workflowId, intent.current()),
    onSuccess: async () => {
      intent.renew()
      await refresh()
    },
  })
}

export function useExport(workflowId: string) {
  const { versions } = useDependencies()
  return useMutation({ mutationFn: (versionId: string) => versions.exportBpmn(workflowId, versionId) })
}

/** "Re-check": today's rules run on the stored BPMN of a version (`GET …/validation`). */
export function useRecheck(workflowId: string) {
  const { versions } = useDependencies()
  return useMutation({ mutationFn: (versionId: string) => versions.validation(workflowId, versionId) })
}
