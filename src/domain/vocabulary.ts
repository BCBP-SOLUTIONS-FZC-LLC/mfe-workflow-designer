// Engine codes the Definition Service speaks. They stay codes in the domain; labels live in presentation
// and an unknown code is shown as sent (LLD §9). Data only: nothing here decides access.

export const VERSION_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const
export type VersionStatus = (typeof VERSION_STATUSES)[number]

export const CHANGE_TYPES = ['STRUCTURAL', 'METADATA_ONLY'] as const
export type ChangeType = (typeof CHANGE_TYPES)[number]

/** Registered step types of a user task (`zeebe:taskDefinition`). The registry may add more: treat others as sent. */
export const STEP_TYPES = ['prep', 'review', 'approve'] as const

/** Department levels (`candidateGroups`). Shown with the tenant's own labels (IAM P-12), never these words. */
export const LEVELS = ['preparator', 'reviewer', 'approver'] as const
export type Level = (typeof LEVELS)[number]

export const ISSUE_SEVERITIES = ['error', 'warning'] as const
export type IssueSeverity = (typeof ISSUE_SEVERITIES)[number]

export const CONNECTOR_FIELD_KINDS = ['string', 'bool', 'int', 'float', 'enum', 'list', 'map', 'any', 'document_ref', 'secret_ref', 'timestamp'] as const
export type ConnectorFieldKind = (typeof CONNECTOR_FIELD_KINDS)[number]

export const WAIT_KINDS = ['receive_task', 'message_boundary'] as const
export type WaitKind = (typeof WAIT_KINDS)[number]

export const SCOPES = ['tenant', 'global'] as const
export type Scope = (typeof SCOPES)[number]

/** The user actions the studio counts (docs/observability/metrics.md). Autosave, live validation and typing are not actions. */
export const WORKFLOW_ACTIONS = [
  'create',
  'clone',
  'archive',
  'start_draft',
  'publish',
  'promote',
  'discard',
  'validate',
  'export',
  'save_starter',
  'upload_starter',
  'delete_starter',
  'write_credential',
  'revoke_credential',
  'create_module',
  'add_module_version',
  'publish_module',
  'archive_module',
] as const
export type WorkflowAction = (typeof WORKFLOW_ACTIONS)[number]
export type WorkflowOutcome = 'success' | 'failure' | 'error'

export function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value)
}
