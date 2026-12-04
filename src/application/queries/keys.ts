// TanStack Query keys, one family per resource: ['workflows', slug, resource, ...params] (LLD §10). The workspace slug is
// in every key so a workspace switch never shows another workspace's data.
import type { WorkflowFilter } from '../../domain/repositories/WorkflowPort'

const root = (slug: string) => ['workflows', slug] as const

export const queryKeys = {
  workflows: (slug: string) => [...root(slug), 'workflow'] as const,
  workflowList: (slug: string, filter: WorkflowFilter) => [...root(slug), 'workflow', 'list', filter] as const,
  workflow: (slug: string, id: string) => [...root(slug), 'workflow', id] as const,
  versions: (slug: string, id: string, page: number) => [...root(slug), 'workflow', id, 'versions', page] as const,
  version: (slug: string, id: string, versionId: string) => [...root(slug), 'workflow', id, 'version', versionId] as const,
  nodes: (slug: string, versionId: string) => [...root(slug), 'nodes', versionId] as const,
  diff: (slug: string, id: string, base: string, target: string) => [...root(slug), 'workflow', id, 'diff', base, target] as const,
  runs: (slug: string, versionId: string, status: string) => [...root(slug), 'runs', versionId, status] as const,
  people: (slug: string, ids: readonly string[]) => [...root(slug), 'people', [...ids].sort()] as const,
  levelLabels: (slug: string) => [...root(slug), 'level-labels'] as const,
  draft: (slug: string, id: string) => [...root(slug), 'draft', id] as const,
  allowedElements: (slug: string) => [...root(slug), 'allowed-elements'] as const,
  departments: (slug: string) => [...root(slug), 'departments'] as const,
  members: (slug: string, departmentId: string) => [...root(slug), 'members', departmentId] as const,
  allModules: (slug: string) => [...root(slug), 'module'] as const,
  moduleList: (slug: string, filter: object) => [...root(slug), 'module', 'page', filter] as const,
  moduleVersions: (slug: string, id: string, page: number) => [...root(slug), 'module', id, 'versions', page] as const,
  moduleUsages: (slug: string, id: string) => [...root(slug), 'module', id, 'usages'] as const,
  moduleVersion: (slug: string, id: string, versionId: string) => [...root(slug), 'module', id, 'version', versionId] as const,
  modules: (slug: string) => [...root(slug), 'module', 'list'] as const,
  module: (slug: string, id: string) => [...root(slug), 'module', id] as const,
  contract: (slug: string, id: string, versionId: string) => [...root(slug), 'module', id, 'contract', versionId] as const,
  registry: (slug: string) => [...root(slug), 'connector-registry'] as const,
  attentionCount: (slug: string) => [...root(slug), 'workflow', 'attention-count'] as const,
  starters: (slug: string) => [...root(slug), 'starter'] as const,
  starterList: (slug: string, filter: { page?: number; limit?: number }) => [...root(slug), 'starter', 'list', filter] as const,
  starterGallery: (slug: string, filter: { page: number; q: string; category: string }) => [...root(slug), 'starter', 'gallery', filter] as const,
  starter: (slug: string, id: string) => [...root(slug), 'starter', id] as const,
}
