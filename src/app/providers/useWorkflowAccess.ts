import { useHasPermission, useReadOnly } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'

/**
 * Who may change a workflow: `manage:workflows`, and not in a read-only workspace. These are UI hints; the Definition
 * Service decides (`AdminRoles`: tenant_admin, tenant_owner). web-shell does not hold the key yet (web-shell-change-draft.md),
 * so until it does nobody sees a write control: the remote never widens access with another key such as `update:tender`.
 */
export function useWorkflowAccess(): { canWrite: boolean; canManageCredentials: boolean } {
  const canUpdate = useHasPermission('manage', 'workflows')
  // Connector credentials are a separate grant (spec §4.3): storing a secret is not the same as editing a workflow.
  const canCredentials = useHasPermission('manage', 'connector-credentials')
  const readOnly = useReadOnly()
  return { canWrite: canUpdate && !readOnly, canManageCredentials: canCredentials && !readOnly }
}
