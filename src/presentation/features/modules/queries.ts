// D4's server state: the library, a module and its versions, contract and usages, and the actions on them. Each action that
// is a POST carries one Idempotency-Key per user intent; the DELETE (archive) takes none from the SDK.
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../../application/queries/keys'
import { MODULE_PAGE_SIZE, type ModuleListState } from '../../../application/queries/moduleList'
import { useIntent } from '../detail/queries'
import { useDependencies } from '../../state/dependencies'

export const MODULE_VERSIONS_PAGE = 20

export function useModuleList(state: ModuleListState) {
  const { workspace, modules } = useDependencies()
  const filter = { page: state.page, limit: MODULE_PAGE_SIZE, ...(state.q ? { q: state.q } : {}), ...(state.scope !== 'all' ? { scope: state.scope } : {}) }
  return useQuery({ queryKey: queryKeys.moduleList(workspace, filter), queryFn: ({ signal }) => modules.list(filter, signal), placeholderData: keepPreviousData })
}

export function useModule(id: string) {
  const { workspace, modules } = useDependencies()
  return useQuery({ queryKey: queryKeys.module(workspace, id), queryFn: ({ signal }) => modules.get(id, signal) })
}

export function useModuleVersions(id: string, page: number) {
  const { workspace, modules } = useDependencies()
  return useQuery({ queryKey: queryKeys.moduleVersions(workspace, id, page), queryFn: ({ signal }) => modules.versions(id, { page, limit: MODULE_VERSIONS_PAGE }, signal), placeholderData: keepPreviousData })
}

export function useModuleVersion(id: string, versionId: string | undefined) {
  const { workspace, modules } = useDependencies()
  return useQuery({
    queryKey: queryKeys.moduleVersion(workspace, id, versionId ?? ''),
    queryFn: ({ signal }) => modules.version(id, versionId!, signal),
    enabled: versionId !== undefined,
    staleTime: Infinity,
  })
}

/** A version's contract. A published version is frozen, so it is kept for the session. */
export function useContractOf(id: string, versionId: string | undefined) {
  const { workspace, modules } = useDependencies()
  return useQuery({
    queryKey: queryKeys.contract(workspace, id, versionId ?? ''),
    queryFn: ({ signal }) => modules.contract(id, versionId!, signal),
    enabled: versionId !== undefined,
    staleTime: Infinity,
  })
}

export function useUsages(id: string) {
  const { workspace, modules } = useDependencies()
  return useQuery({ queryKey: queryKeys.moduleUsages(workspace, id), queryFn: ({ signal }) => modules.usages(id, signal) })
}

function useRefresh() {
  const { workspace } = useDependencies()
  const queries = useQueryClient()
  return () => queries.invalidateQueries({ queryKey: queryKeys.allModules(workspace) })
}

export function useCreateModule() {
  const { modules } = useDependencies()
  const intent = useIntent()
  const refresh = useRefresh()
  const mutation = useMutation({
    mutationFn: (input: { name: string; description?: string; bpmnXml: string }) => modules.create(input, intent.current()),
    onSuccess: async () => {
      intent.renew()
      await refresh()
    },
  })
  return { ...mutation, renewIntent: intent.renew }
}

export function useAddVersion(id: string) {
  const { modules } = useDependencies()
  const intent = useIntent()
  const refresh = useRefresh()
  const mutation = useMutation({
    mutationFn: (input: { bpmnXml?: string }) => modules.addVersion(id, input, intent.current()),
    onSuccess: async () => {
      intent.renew()
      await refresh()
    },
  })
  return { ...mutation, renewIntent: intent.renew }
}

export function usePublishVersion(id: string) {
  const { modules } = useDependencies()
  const intent = useIntent()
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (versionId: string) => modules.publishVersion(id, versionId, intent.current()),
    onSuccess: async () => {
      intent.renew()
      await refresh()
    },
  })
}

export function useArchiveModule(id: string) {
  const { modules } = useDependencies()
  const refresh = useRefresh()
  return useMutation({ mutationFn: () => modules.archive(id), onSuccess: () => refresh() })
}
