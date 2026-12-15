// The Workflow problem adapter (LLD §11.1, spec §7.9): one reading of every failed Definition call. The SDK has parsed the
// response into a ProblemError; the service's own members (`code`, `invalid_params`, `trace_id`, `current_record_version`,
// `plan_code`, `limit`, `current_count`, `uses`) arrive in `extensions`. The planned release renames some of them to the
// platform's (`errorCode`, `validationErrors`, `traceId`); both are read, so that release needs no UI change.
import { AbortedError, NetworkError, TimeoutError, isProblemError } from '@bcbp-solutions-fzc-llc/frontend-sdk/problem'
import type { ProblemExtras, ProblemField, WorkflowProblem } from '../../domain/entities/problem'

const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const record = (v: unknown): Record<string, unknown> | undefined => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined)

function fieldsOf(extensions: Record<string, unknown>, validationErrors: readonly unknown[] | undefined): ProblemField[] {
  const legacy = extensions['invalid_params']
  if (Array.isArray(legacy)) {
    return legacy.flatMap((item) => {
      const row = record(item)
      return row ? [{ name: text(row['name']), reason: text(row['reason']), ...(text(row['code']) ? { code: text(row['code']) } : {}) }] : []
    })
  }
  return (validationErrors ?? []).flatMap((item) => {
    const row = record(item)
    return row ? [{ name: text(row['field']), reason: text(row['message']), ...(text(row['code']) ? { code: text(row['code']) } : {}) }] : []
  })
}

function usesOf(v: unknown): ProblemExtras['uses'] {
  if (!Array.isArray(v)) return undefined
  return v.flatMap((item) => {
    const row = record(item)
    if (!row) return []
    const versionNumber = num(row['version_number'])
    return [{ workflowId: text(row['workflow_id']), workflowKey: text(row['workflow_key']), status: text(row['status']), ...(versionNumber !== undefined ? { versionNumber } : {}) }]
  })
}

/** The shape of a failed call, or null when it is not an answer from the service (network, timeout, abort). */
export function readProblem(error: unknown): WorkflowProblem | null {
  if (!isProblemError(error)) return null
  const x = error.extensions
  // Codes are compared case-insensitively (commercial spec §9.1): the gateway and the services do not all spell them alike.
  const code = (text(x['code']) || text(error.errorCode)).toUpperCase()
  const traceId = text(x['trace_id']) || text(error.traceId)
  const extras: ProblemExtras = {}
  const current = num(x['current_record_version'])
  if (current !== undefined) extras.currentRecordVersion = current
  if (text(x['plan_code'])) extras.planCode = text(x['plan_code'])
  const limit = num(x['limit'])
  if (limit !== undefined) extras.limit = limit
  const count = num(x['current_count'])
  if (count !== undefined) extras.currentCount = count
  const uses = usesOf(x['uses'])
  if (uses) extras.uses = uses
  return {
    status: error.status,
    code,
    message: error.detail ?? error.title,
    fields: fieldsOf(x, error.validationErrors),
    ...(traceId ? { traceId } : {}),
    extras,
  }
}

/** The caller gave up (a newer validation replaced this one, or the screen closed): not a failure at all. */
export function isAbort(error: unknown): boolean {
  return error instanceof AbortedError || (error instanceof DOMException && error.name === 'AbortError')
}

/** No answer from the service: say the call may not have reached it. A 503 answer is a problem, not this. */
export function isNoAnswer(error: unknown): boolean {
  return error instanceof NetworkError || error instanceof TimeoutError
}
