// What every adapter needs. The Definition Service takes the workspace from the gateway, so its routes carry no tenant ID;
// IAM's paths do, and the composition root supplies the ID of the mount's workspace (read at call time). The remote
// never sends identity in a header or a body (WF-UX-1).
import type { ApiClient } from '@bcbp-solutions-fzc-llc/frontend-sdk/http'

export class MissingWorkspaceError extends Error {
  override readonly name = 'MissingWorkspaceError'
  constructor() {
    super('no tenant ID: the session context has not loaded, so there is no workspace to call')
  }
}

export interface ApiScope {
  readonly client: ApiClient
  readonly tenantId: () => string | undefined
}

export function requireTenant(scope: ApiScope): string {
  const id = scope.tenantId()
  if (!id) throw new MissingWorkspaceError()
  return id
}

/** The request option for an optional abort signal: present only when a signal was given. */
export const withSignal = (signal?: AbortSignal): { signal?: AbortSignal } => (signal ? { signal } : {})
