// The editor's server state: the draft being edited, and the allow-list that builds the palette. The allow-list changes only
// with a release, so it is kept for the session; the draft is read once per mount (the editor owns it while open).
import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '../../../application/queries/keys'
import { useDependencies } from '../../state/dependencies'

export function useDraft(workflowId: string, reload: number) {
  const { workspace, drafts } = useDependencies()
  return useQuery({
    queryKey: [...queryKeys.draft(workspace, workflowId), reload],
    queryFn: ({ signal }) => drafts.get(workflowId, signal),
    staleTime: Infinity,
    gcTime: 0,
  })
}

export function useAllowedElements() {
  const { workspace, catalog } = useDependencies()
  return useQuery({
    queryKey: queryKeys.allowedElements(workspace),
    queryFn: ({ signal }) => catalog.allowedElements(signal),
    staleTime: Infinity,
  })
}

/** Whether reading the stored diagram into the model would drop something (see `lossyContent`). */
export function useLossyContent(xml: string | undefined) {
  const { lossyContent } = useDependencies()
  return useQuery({ queryKey: ['workflows', 'lossy', xml?.length ?? 0, xml?.slice(0, 64) ?? ''], queryFn: () => lossyContent(xml!), enabled: xml !== undefined, staleTime: Infinity, gcTime: 0 })
}

// ── What the properties panel picks from ─────────────────────────────────────────────────────────────

/** The tenant's departments (IAM P-3). A lane takes an active one. */
export function useDepartments() {
  const { workspace, people } = useDependencies()
  return useQuery({ queryKey: queryKeys.departments(workspace), queryFn: ({ signal }) => people.tenantDepartments(signal), staleTime: 60_000 })
}

/** A department's members and their level (IAM P-9): the default-person picker filters them to the step's level. */
export function useMembers(departmentId: string | undefined) {
  const { workspace, people } = useDependencies()
  return useQuery({
    queryKey: queryKeys.members(workspace, departmentId ?? ''),
    queryFn: ({ signal }) => people.departmentMembers(departmentId!, signal),
    enabled: departmentId !== undefined,
    staleTime: 60_000,
  })
}

/** Connector types and their fields. They change only with a release, so they are kept for the session. */
export function useConnectorRegistry() {
  const { workspace, catalog } = useDependencies()
  return useQuery({ queryKey: queryKeys.registry(workspace), queryFn: ({ signal }) => catalog.connectorRegistry(signal), staleTime: Infinity })
}

export function useModuleLibrary() {
  const { workspace, modules } = useDependencies()
  return useQuery({ queryKey: queryKeys.modules(workspace), queryFn: ({ signal }) => modules.list({ limit: 100 }, signal), staleTime: 60_000 })
}

/** The contract of a module's active version: which lanes a call must map and which steps it must give a person. */
export function useModuleContract(processId: string | undefined, library: { id: string; processId: string; activeVersionId?: string }[] | undefined) {
  const { workspace, modules } = useDependencies()
  const found = library?.find((m) => m.processId === processId)
  return useQuery({
    queryKey: queryKeys.contract(workspace, found?.id ?? '', found?.activeVersionId ?? ''),
    queryFn: ({ signal }) => modules.contract(found!.id, found!.activeVersionId!, signal),
    enabled: found?.activeVersionId !== undefined,
    staleTime: Infinity,
  })
}
