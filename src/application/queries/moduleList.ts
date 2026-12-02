// D4's list state (page, search, scope) in the URL, pure (spec D4, LLD §7.7).
export const MODULE_PAGE_SIZE = 20

export type ModuleScopeFilter = 'all' | 'tenant' | 'global'
export type ModuleListState = { page: number; q: string; scope: ModuleScopeFilter }

const SCOPES: readonly ModuleScopeFilter[] = ['all', 'tenant', 'global']

export function parseModuleListState(params: URLSearchParams): ModuleListState {
  const page = Number(params.get('page'))
  const scope = params.get('scope') as ModuleScopeFilter
  return { page: Number.isInteger(page) && page >= 1 ? page : 1, q: params.get('q') ?? '', scope: SCOPES.includes(scope) ? scope : 'all' }
}

export function toModuleListParams(state: ModuleListState): URLSearchParams {
  const params = new URLSearchParams()
  if (state.page > 1) params.set('page', String(state.page))
  if (state.q) params.set('q', state.q)
  if (state.scope !== 'all') params.set('scope', state.scope)
  return params
}

/** Only a workspace's own modules can be changed here: the platform's are read only. */
export function canChangeModule(module: { scope: string }): boolean {
  return module.scope === 'tenant'
}
