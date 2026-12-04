import type { DraftSaved, Version, WriteResult } from '../entities/definition'
import type { IdempotencyKey, RecordVersion } from '../value-objects/ids'

/** A name or description saved here applies to the workflow at once and is not undone by discarding the draft. */
export type DraftEdit = { name?: string; description?: string; bpmnXml?: string }

export interface DraftPort {
  get(workflowId: string, signal?: AbortSignal): Promise<Version>
  init(workflowId: string, key: IdempotencyKey, signal?: AbortSignal): Promise<WriteResult>
  /** Sends the lock token as If-Match. A stale token answers 409 DRAFT_CONCURRENCY. The SDK sends no Idempotency-Key on PUT or DELETE. */
  save(workflowId: string, edit: DraftEdit, recordVersion: RecordVersion, signal?: AbortSignal): Promise<DraftSaved>
  discard(workflowId: string, signal?: AbortSignal): Promise<void>
}
