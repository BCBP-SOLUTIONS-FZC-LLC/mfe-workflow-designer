// Pure rules over the Definition Service types (LLD §6.1, §6.3, §7). No React, no SDK.
import type { BpmnIssue, VersionSummary, WorkflowSummary } from '../entities/definition'
import type { WorkflowProblem } from '../entities/problem'
import { CONNECTOR_FIELD_KINDS, isOneOf, type WorkflowOutcome } from '../vocabulary'

/** What the list shows for a workflow. "Archived" means no active version, which includes never published. */
export type DerivedStatus =
  | { kind: 'published'; versionNumber: number; draftInProgress: boolean }
  | { kind: 'draft' }
  | { kind: 'archived' }

export function derivedStatus(workflow: Pick<WorkflowSummary, 'activeVersionId' | 'activeVersionNumber' | 'hasDraft'>): DerivedStatus {
  if (workflow.activeVersionId !== undefined) {
    return { kind: 'published', versionNumber: workflow.activeVersionNumber ?? 0, draftInProgress: workflow.hasDraft }
  }
  return workflow.hasDraft ? { kind: 'draft' } : { kind: 'archived' }
}

/** Publish needs a draft that last validated with no error-severity issue, and no save waiting. Warnings never block. */
export function publishEnabled(input: { issues: readonly BpmnIssue[] | null; savePending: boolean; validating: boolean }): boolean {
  if (input.issues === null || input.savePending || input.validating) return false
  return !input.issues.some((issue) => issue.severity === 'error')
}

/** Only a published, valid version can be promoted (409 INVALID_VERSION_STATUS otherwise). */
export function canPromote(version: Pick<VersionSummary, 'status' | 'isValid'>): boolean {
  return version.status === 'PUBLISHED' && version.isValid
}

/** Clone and "save as starter" take a published or archived version. */
export function canCopyVersion(version: Pick<VersionSummary, 'status'>): boolean {
  return version.status === 'PUBLISHED' || version.status === 'ARCHIVED'
}

/** An invalid active version blocks new runs until a fixed draft is published or a valid older version is promoted. */
export function needsAttention(version: Pick<VersionSummary, 'isValid'> | undefined): boolean {
  return version !== undefined && !version.isValid
}

/** Catalogue keys for the frequent BPMN issue codes (spec D3 table). Anything else falls back to the server's message. */
const ISSUE_KEYS: Record<string, string> = {
  TASK_NOT_IN_LANE: 'editor.issue.TASK_NOT_IN_LANE',
  MISSING_DEPT_ID: 'editor.issue.DEPARTMENT',
  INVALID_DEPT_ID: 'editor.issue.DEPARTMENT',
  CANDIDATE_USERS_EMPTY: 'editor.issue.CANDIDATE_USERS_EMPTY',
  SPLIT_WITHOUT_GATEWAY: 'editor.issue.SPLIT_WITHOUT_GATEWAY',
  UNMATCHED_GATEWAY: 'editor.issue.UNMATCHED_GATEWAY',
  DANGLING_NODE: 'editor.issue.NOT_CONNECTED',
  UNREACHABLE_NODE: 'editor.issue.NOT_CONNECTED',
  NO_START_EVENT: 'editor.issue.START_END',
  MULTIPLE_START_EVENTS: 'editor.issue.START_END',
  NO_END_EVENT: 'editor.issue.START_END',
  UNGUARDED_LOOP: 'editor.issue.LOOP',
  UNSUPPORTED_REVERT_TARGET: 'editor.issue.LOOP',
  INVALID_SLA_DURATION: 'editor.issue.SLA_DURATION',
  INVALID_TASK_SCHEDULE: 'editor.issue.TASK_SCHEDULE',
  CONNECTOR_SECRET_AUTHORED: 'editor.issue.CONNECTOR_SECRET_AUTHORED',
  UNKNOWN_CONNECTOR_TYPE: 'editor.issue.UNKNOWN_CONNECTOR_TYPE',
  REJECTED_ELEMENT: 'editor.issue.ELEMENT',
  UNSUPPORTED_ELEMENT: 'editor.issue.ELEMENT',
  MULTIPLE_PROCESSES: 'editor.issue.ONE_POOL',
  NO_RUNNABLE_PROCESS: 'editor.issue.ONE_POOL',
  UNRESOLVED_CALLED_ELEMENT: 'editor.issue.MODULE',
  CALLED_ELEMENT_CYCLE: 'editor.issue.MODULE',
  MISSING_DEPT_INPUT_FOR_MODULE: 'editor.issue.MODULE',
  TASK_LIMIT_EXCEEDED: 'editor.issue.TOO_LARGE',
  LANE_LIMIT_EXCEEDED: 'editor.issue.TOO_LARGE',
  IGNORED_LANE_WORK: 'editor.issue.IGNORED_LANE',
}

export const ISSUE_CATALOGUE_KEYS: readonly string[] = [...new Set(Object.values(ISSUE_KEYS))]

/** The catalogue key for an issue code, or null: show the server's `message` as sent. */
export function issueTextKey(code: string): string | null {
  return Object.prototype.hasOwnProperty.call(ISSUE_KEYS, code) ? ISSUE_KEYS[code]! : null
}

// ---- Authoring rules (LLD §6.3) ------------------------------------------------------------------

/** A lane (department) name may not contain `/`, `::` or `~`. */
export function laneNameAllowed(name: string): boolean {
  return name.length > 0 && !name.includes('/') && !name.includes('::') && !name.includes('~')
}

/** A user task carries exactly one default person today (WF-FE-Q13). */
export function defaultPersonRule(candidateUsers: readonly string[]): 'none' | 'one' | 'many' {
  if (candidateUsers.length === 0) return 'none'
  return candidateUsers.length === 1 ? 'one' : 'many'
}

/** A positive ISO 8601 duration such as PT48H or P5D, as a timer boundary or SLA takes it. */
export function slaDurationValid(value: string): boolean {
  const match = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(value)
  if (!match || value === 'P' || value.endsWith('T')) return false
  return match.slice(1).some((part) => part !== undefined && Number(part) > 0)
}

/** Due and follow-up dates are RFC 3339 date-times only (a date alone, or a relative duration, is refused). */
export function taskDateValid(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-](\d{2}):(\d{2}))$/.exec(value)
  if (!match) return false
  const [, year, month, day, hour, minute, second] = match.map(Number)
  const daysInMonth = new Date(Date.UTC(year!, month!, 0)).getUTCDate()
  return month! >= 1 && month! <= 12 && day! >= 1 && day! <= daysInMonth && hour! <= 23 && minute! <= 59 && second! <= 60
}

/** A `secret_ref` field is never an editor input: its value comes from a stored credential (WF-UX-11). */
export function isSecretField(kind: string): boolean {
  return kind === 'secret_ref'
}

export function authorableFields<T extends { kind: string }>(fields: readonly T[]): T[] {
  return fields.filter((field) => !isSecretField(field.kind))
}

export function secretFields<T extends { kind: string }>(fields: readonly T[]): T[] {
  return fields.filter((field) => isSecretField(field.kind))
}

export function isKnownFieldKind(kind: string): boolean {
  return isOneOf(CONNECTOR_FIELD_KINDS, kind)
}

/** A credential field name: letters, digits, `_`, `-`, at most 128. */
export function credentialFieldNameValid(name: string): boolean {
  return name.length >= 1 && name.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(name)
}

/**
 * How a failed call counts in the metrics: `failure` when the service refused it for a reason (a 4xx: a rule, a conflict, a
 * limit, a missing permission), `error` when it did not answer or faulted (a 5xx, no response).
 */
export function outcomeOfFailure(problem: Pick<WorkflowProblem, 'status'> | null): Exclude<WorkflowOutcome, 'success'> {
  return problem !== null && problem.status >= 400 && problem.status < 500 ? 'failure' : 'error'
}

// ---- Draft conflicts (LLD §7.5) ----------------------------------------------------------------------

export type DraftConflictPlan =
  | { kind: 'dialog'; currentRecordVersion: number }
  | { kind: 'retry-once' }

/** 409 DRAFT_CONCURRENCY: with `current_record_version` someone else saved (ask); without it a save is in flight (retry once). */
export function planConflict(extras: { currentRecordVersion?: number }): DraftConflictPlan {
  return typeof extras.currentRecordVersion === 'number' ? { kind: 'dialog', currentRecordVersion: extras.currentRecordVersion } : { kind: 'retry-once' }
}

/** Retry only on 429 or 503, and only for reads or keyed calls; never on 409 or 422 (WF-UX-6, LLD §7.10). */
export function mayRetry(input: { status: number; keyed: boolean; read: boolean }): boolean {
  if (input.status !== 429 && input.status !== 503) return false
  return input.read || input.keyed
}
