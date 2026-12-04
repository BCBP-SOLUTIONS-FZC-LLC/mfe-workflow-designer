// Small checked values. Each `parse*` returns null when the input is not acceptable, so callers decide how to show it.

declare const brand: unique symbol
type Brand<T, B extends string> = T & { readonly [brand]: B }

/** The draft lock token (`record_version`, ≥ 1, sent as If-Match). */
export type RecordVersion = Brand<number, 'RecordVersion'>

export function parseRecordVersion(value: unknown): RecordVersion | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 ? (value as RecordVersion) : null
}

/** A workflow key: 1-255 characters, case-sensitive, immutable once created. */
export type WorkflowKey = Brand<string, 'WorkflowKey'>

export const WORKFLOW_KEY_MAX = 255

export function parseWorkflowKey(value: unknown): WorkflowKey | null {
  return typeof value === 'string' && value.length >= 1 && value.length <= WORKFLOW_KEY_MAX && value.trim() === value ? (value as WorkflowKey) : null
}

/** One per user intent, reused on automatic retry (WF-UX-6). */
export type IdempotencyKey = Brand<string, 'IdempotencyKey'>

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value)
}

export function parseIdempotencyKey(value: unknown): IdempotencyKey | null {
  return isUuid(value) ? (value as IdempotencyKey) : null
}
